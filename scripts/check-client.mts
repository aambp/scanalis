// Vérifie que le script client (dans un gabarit TS) reste du JavaScript valide : npx tsx scripts/check-client.mts
import { layout } from '../src/ui/layout';
const h = String(await layout('t', 'x'));
const js = h.split('<script>').pop()!.split('</script>')[0];
new Function(js);
console.log('script client OK', js.length, 'caractères');
