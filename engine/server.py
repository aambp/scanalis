"""Moteur d'analyse approfondie Cyberalis.
POST /scan {host, scan_id, token, callback} -> 202, puis renvoie les résultats au Worker (callback).
Aucune exploitation : protocoles TLS, ports courants, fichiers sensibles exposés, modèles nuclei non intrusifs.
"""
import json, socket, ssl, subprocess, threading, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

UA = 'Cyberalis/1.0 (+https://cyberalis.amn-conseil.fr/bot)'

def chk(id, cat, title, status, weight, detail, fix=None):
    d = {'id': id, 'category': cat, 'title': title, 'status': status, 'weight': weight, 'detail': detail}
    if fix: d['fix'] = fix
    return d

# ---------- TLS ----------
def tls_try(host, version):
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    try: ctx.set_ciphers('ALL:@SECLEVEL=0')
    except ssl.SSLError: pass
    ctx.minimum_version = version
    ctx.maximum_version = version
    try:
        with socket.create_connection((host, 443), timeout=8) as s, ctx.wrap_socket(s, server_hostname=host) as t:
            return t.cipher()
    except Exception:
        return None

def tls_checks(host):
    out = []
    V = ssl.TLSVersion
    res = {name: tls_try(host, v) for name, v in [('TLS 1.0', V.TLSv1), ('TLS 1.1', V.TLSv1_1), ('TLS 1.2', V.TLSv1_2), ('TLS 1.3', V.TLSv1_3)]}
    if not any(res.values()):
        return [chk('tls', 'tls', 'TLS approfondi', 'info', 0, 'Connexion TLS impossible sur le port 443 : tests de protocoles non réalisés.')]
    old = [k for k in ('TLS 1.0', 'TLS 1.1') if res[k]]
    out.append(chk('tls-old', 'tls', 'Protocoles TLS obsolètes', 'fail' if old else 'pass', 8,
        f"Le serveur accepte encore {', '.join(old)} (vulnérables, abandonnés par les navigateurs)." if old else 'TLS 1.0 et 1.1 refusés.',
        '# nginx\nssl_protocols TLSv1.2 TLSv1.3;\n# Apache\nSSLProtocol -all +TLSv1.2 +TLSv1.3' if old else None))
    out.append(chk('tls13', 'tls', 'TLS 1.3', 'pass' if res['TLS 1.3'] else 'warn', 3,
        'TLS 1.3 pris en charge.' if res['TLS 1.3'] else 'TLS 1.3 non pris en charge (plus rapide et plus sûr).',
        None if res['TLS 1.3'] else '# nginx\nssl_protocols TLSv1.2 TLSv1.3;'))
    weak = []
    for name, ciphers in [('3DES', '3DES'), ('RC4', 'RC4'), ('NULL', 'eNULL'), ('EXPORT', 'EXP')]:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
        ctx.maximum_version = ssl.TLSVersion.TLSv1_2
        try: ctx.set_ciphers(ciphers + ':@SECLEVEL=0')
        except ssl.SSLError: continue  # suite absente de l'OpenSSL local : non testable
        try:
            with socket.create_connection((host, 443), timeout=8) as s, ctx.wrap_socket(s, server_hostname=host):
                weak.append(name)
        except Exception: pass
    out.append(chk('tls-ciphers', 'tls', 'Suites de chiffrement faibles', 'fail' if weak else 'pass', 8,
        f"Suites faibles acceptées : {', '.join(weak)}." if weak else 'Aucune suite faible testée n\'est acceptée.',
        '# nginx (profil Mozilla « intermediate »)\nssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;\nssl_prefer_server_ciphers off;' if weak else None))
    # Chaîne de certificat réellement servie
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((host, 443), timeout=8) as s, ctx.wrap_socket(s, server_hostname=host) as t:
            cert = t.getpeercert()
            days = int((ssl.cert_time_to_seconds(cert['notAfter']) - time.time()) // 86400)
            issuer = dict(x[0] for x in cert.get('issuer', ())).get('organizationName', '?')
            out.append(chk('cert-chain', 'tls', 'Certificat servi', 'warn' if days < 14 else 'pass', 15,
                f'Chaîne valide, émis par {issuer}, expire dans {days} jour(s).',
                'Renouveler le certificat et automatiser (ACME).' if days < 14 else None))
    except ssl.SSLCertVerificationError as e:
        out.append(chk('cert-chain', 'tls', 'Certificat servi', 'fail', 15, f'Certificat refusé par les navigateurs : {e.verify_message}.',
            'Installer un certificat valide pour ce nom, avec sa chaîne intermédiaire complète (fullchain.pem).'))
    except Exception as e:
        out.append(chk('cert-chain', 'tls', 'Certificat servi', 'info', 0, f'Connexion TLS impossible : {e}.'))
    return out

# ---------- Ports ----------
RISKY = {21: 'FTP', 23: 'Telnet', 25: 'SMTP', 110: 'POP3', 135: 'MS-RPC', 139: 'NetBIOS', 445: 'SMB', 1433: 'SQL Server', 1521: 'Oracle',
         2049: 'NFS', 2375: 'Docker API', 3306: 'MySQL', 3389: 'Bureau à distance (RDP)', 5432: 'PostgreSQL', 5900: 'VNC', 5984: 'CouchDB',
         6379: 'Redis', 8080: 'HTTP alternatif', 8443: 'HTTPS alternatif', 9200: 'Elasticsearch', 11211: 'Memcached', 27017: 'MongoDB'}
CRITICAL = {23, 445, 2375, 3306, 3389, 5432, 5900, 5984, 6379, 9200, 11211, 27017, 1433, 1521, 2049}

def port_checks(host):
    try:
        p = subprocess.run(['naabu', '-host', host, '-top-ports', '100', '-scan-type', 'c', '-rate', '150', '-timeout', '1500', '-retries', '1', '-silent', '-json', '-disable-update-check'],
                           capture_output=True, text=True, timeout=150)
        ports = sorted({json.loads(l)['port'] for l in p.stdout.splitlines() if l.strip().startswith('{')})
    except Exception as e:
        return [chk('ports', 'ports', 'Ports ouverts', 'info', 0, f'Scan de ports indisponible ({e}).')]
    crit = [f'{x} ({RISKY[x]})' for x in ports if x in CRITICAL]
    other = [f'{x}' + (f' ({RISKY[x]})' if x in RISKY else '') for x in ports if x not in CRITICAL and x not in (80, 443)]
    out = [chk('ports-critical', 'ports', 'Services sensibles exposés', 'fail' if crit else 'pass', 15,
        f"Accessibles depuis Internet : {', '.join(crit)}. Bases de données et accès distants ne doivent jamais l'être." if crit else 'Aucune base de données ni accès distant exposé parmi les 100 ports les plus courants.',
        'Fermer ces ports au pare-feu ou les restreindre à vos IP / VPN :\n# ufw\nufw deny <port>\n# ou écouter seulement en local : bind-address = 127.0.0.1' if crit else None)]
    out.append(chk('ports-open', 'ports', 'Ports ouverts', 'warn' if other else 'pass', 4,
        f"Ports ouverts hors 80/443 : {', '.join(other)}." if other else f"Seuls les ports web sont ouverts ({', '.join(map(str, ports)) or 'aucun détecté'}).",
        'Vérifier que chaque service est nécessaire et à jour ; fermer les autres.' if other else None))
    return out

# ---------- Fichiers sensibles ----------
FILES = [
    ('/.git/HEAD', lambda b: b.startswith(b'ref:') or len(b.strip()) == 40, 'Dépôt Git exposé : tout le code source (et souvent des mots de passe) est téléchargeable.'),
    ('/.env', lambda b: b'=' in b and (b'DB_' in b or b'APP_' in b or b'KEY' in b or b'PASSWORD' in b), 'Fichier .env exposé : identifiants et clés secrètes lisibles.'),
    ('/.svn/entries', lambda b: b'dir' in b[:200], 'Dépôt SVN exposé.'),
    ('/wp-config.php.bak', lambda b: b'DB_PASSWORD' in b, 'Sauvegarde de wp-config.php exposée avec le mot de passe de la base.'),
    ('/wp-config.php~', lambda b: b'DB_PASSWORD' in b, 'Copie de wp-config.php exposée.'),
    ('/config.php.bak', lambda b: b'<?php' in b, 'Sauvegarde de configuration PHP exposée.'),
    ('/.DS_Store', lambda b: b.startswith(b'\x00\x00\x00\x01Bud1'), 'Fichier .DS_Store : révèle l\'arborescence du serveur.'),
    ('/backup.zip', lambda b: b.startswith(b'PK'), 'Archive de sauvegarde téléchargeable.'),
    ('/backup.sql', lambda b: b'INSERT INTO' in b or b'CREATE TABLE' in b, 'Export de base de données téléchargeable.'),
    ('/dump.sql', lambda b: b'INSERT INTO' in b or b'CREATE TABLE' in b, 'Export de base de données téléchargeable.'),
    ('/db.sql', lambda b: b'INSERT INTO' in b or b'CREATE TABLE' in b, 'Export de base de données téléchargeable.'),
    ('/phpinfo.php', lambda b: b'phpinfo()' in b or b'PHP Version' in b, 'phpinfo() exposé : configuration complète du serveur visible.'),
    ('/info.php', lambda b: b'PHP Version' in b, 'phpinfo() exposé.'),
    ('/server-status', lambda b: b'Apache Server Status' in b, 'Page server-status Apache publique.'),
    ('/.htpasswd', lambda b: b':$' in b or b':{SHA}' in b, 'Fichier de mots de passe .htpasswd exposé.'),
    ('/.aws/credentials', lambda b: b'aws_access_key_id' in b, 'Clés AWS exposées.'),
    ('/.git/config', lambda b: b'[core]' in b, 'Configuration Git exposée.'),
    ('/debug.log', lambda b: b'PHP ' in b or b'Stack trace' in b, 'Journal de débogage public.'),
    ('/wp-content/debug.log', lambda b: b'PHP ' in b, 'Journal de débogage WordPress public.'),
    ('/.vscode/sftp.json', lambda b: b'password' in b.lower(), 'Identifiants SFTP d\'éditeur exposés.'),
    ('/docker-compose.yml', lambda b: b'services:' in b, 'Fichier docker-compose exposé (architecture, parfois mots de passe).'),
    ('/composer.lock', lambda b: b'"packages"' in b, 'composer.lock exposé : versions exactes des dépendances visibles.'),
    ('/package.json', lambda b: b'"dependencies"' in b, 'package.json exposé : dépendances visibles.'),
    ('/adminer.php', lambda b: b'Adminer' in b, 'Adminer (gestion de base de données) accessible publiquement.'),
    ('/phpmyadmin/', lambda b: b'phpMyAdmin' in b, 'phpMyAdmin accessible publiquement.'),
]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
OPENER = urllib.request.build_opener(NoRedirect)

def get(url, limit=65536):
    try:
        r = OPENER.open(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=8)
        return r.status, r.read(limit)
    except urllib.error.HTTPError as e: return e.code, b''
    except Exception: return 0, b''

def file_checks(host):
    base = f'https://{host}'
    # Témoin : un serveur qui répond 200 à tout (soft 404) est neutralisé par les signatures de contenu
    found, reached = [], 0
    with ThreadPoolExecutor(8) as ex:
        for (path, sig, why), (st, body) in zip(FILES, ex.map(lambda f: get(base + f[0]), FILES)):
            if st: reached += 1
            if st == 200 and body and sig(body): found.append((path, why))
    if not reached:
        return [chk('files', 'files', 'Fichiers sensibles exposés', 'info', 0, 'Serveur injoignable : emplacements sensibles non testés.')]
    if not found:
        return [chk('files', 'files', 'Fichiers sensibles exposés', 'pass', 20, f'{len(FILES)} emplacements sensibles testés (.git, .env, sauvegardes, phpinfo…) : rien d\'exposé.')]
    return [chk(f'file{p.replace("/", "-")}', 'files', f'Exposé : {p}', 'fail', 20, w,
                '# nginx : bloquer les fichiers cachés et sauvegardes\nlocation ~ /\\.(?!well-known) { deny all; }\nlocation ~* \\.(bak|sql|zip|log|old)$ { deny all; }\nPuis supprimer le fichier du serveur et changer les secrets concernés.') for p, w in found]

# ---------- nuclei ----------
def nuclei_checks(host):
    try:
        p = subprocess.run(['nuclei', '-u', f'https://{host}', '-severity', 'critical,high,medium', '-tags', 'cve,exposure,misconfig,default-login,takeover',
                            '-etags', 'dos,intrusive,fuzz,bruteforce', '-exclude-type', 'dns,network,headless', '-ni', '-rl', '30', '-c', '10', '-timeout', '8',
                            '-max-host-error', '15', '-jsonl', '-silent', '-duc', '-no-color'],
                           capture_output=True, text=True, timeout=260)
        out_lines = p.stdout
    except subprocess.TimeoutExpired as e:
        out_lines = (e.stdout or b'').decode() if isinstance(e.stdout, bytes) else (e.stdout or '')
    except Exception as e:
        return [chk('vulns', 'vulns', 'Vulnérabilités connues', 'info', 0, f'Moteur nuclei indisponible ({e}).')]
    seen, out = set(), []
    for l in out_lines.splitlines():
        try: j = json.loads(l)
        except Exception: continue
        tid = j.get('template-id'); info = j.get('info', {})
        if tid in seen: continue
        seen.add(tid)
        sev = info.get('severity', 'medium')
        name = info.get('name', tid)
        ref = (info.get('reference') or [''])[0] if isinstance(info.get('reference'), list) else ''
        out.append(chk(f'nuclei-{tid}', 'vulns', name, 'fail' if sev in ('critical', 'high') else 'warn',
                       25 if sev == 'critical' else 15 if sev == 'high' else 6,
                       f"[{sev.upper()}] {(info.get('description') or name).strip()[:400]} — trouvé sur {j.get('matched-at', host)}",
                       ((info.get('remediation') or 'Appliquer le correctif de l\'éditeur ou désactiver le composant concerné.').strip()[:500] + (f'\nRéférence : {ref}' if ref else ''))))
    if not out:
        out.append(chk('vulns', 'vulns', 'Vulnérabilités connues', 'pass', 25, 'Aucune vulnérabilité connue critique, haute ou moyenne détectée par les modèles nuclei.'))
    return out

def run(job):
    host = job['host']
    t0 = time.time()
    with ThreadPoolExecutor(4) as ex:
        futs = [ex.submit(f, host) for f in (tls_checks, port_checks, file_checks, nuclei_checks)]
        checks = []
        for f in futs:
            try: checks += f.result(timeout=300)
            except Exception as e: checks.append(chk('engine-err', 'vulns', 'Erreur moteur', 'info', 0, str(e)[:200]))
    body = json.dumps({'scan_id': job['scan_id'], 'token': job['token'], 'checks': checks, 'duration_ms': int((time.time() - t0) * 1000)}).encode()
    for attempt in range(4):
        try:
            urllib.request.urlopen(urllib.request.Request(job['callback'], data=body, method='POST', headers={'content-type': 'application/json', 'User-Agent': UA}), timeout=20)
            return
        except Exception as e:
            print('callback failed', attempt, e); time.sleep(5 * (attempt + 1))

class H(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(b'ok')
    def do_POST(self):
        if self.path != '/scan':
            self.send_response(404); self.end_headers(); return
        job = json.loads(self.rfile.read(int(self.headers.get('content-length', 0))) or b'{}')
        if not all(k in job for k in ('host', 'scan_id', 'token', 'callback')):
            self.send_response(400); self.end_headers(); return
        threading.Thread(target=run, args=(job,), daemon=True).start()
        self.send_response(202); self.end_headers(); self.wfile.write(b'accepted')

if __name__ == '__main__':
    print('Cyberalis engine on :8080')
    ThreadingHTTPServer(('0.0.0.0', 8080), H).serve_forever()
