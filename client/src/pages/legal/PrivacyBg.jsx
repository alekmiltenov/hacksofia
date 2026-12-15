import { EVENT } from '../../config.js';

// Placeholder until the approved text arrives: replace this whole file with the text.
export default function PrivacyBg() {
  return (
    <p>
      Текстът се подготвя и ще бъде тук преди отварянето на записванията. Въпроси дотогава: <a href={`mailto:${EVENT.contactEmail}`}>{EVENT.contactEmail}</a>.
    </p>
  );
}
