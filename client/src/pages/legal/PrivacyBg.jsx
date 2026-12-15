import { EVENT } from '../../config.js';

// Placeholder until the approved text arrives: replace this whole file with the text.
export default function PrivacyBg() {
  return (
    <p>
      Още пишем този текст. Ако дотогава имаш въпроси, пиши ни на <a href={`mailto:${EVENT.contactEmail}`}>{EVENT.contactEmail}</a>.
    </p>
  );
}
