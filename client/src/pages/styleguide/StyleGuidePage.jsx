import Button from '../../ui/Button.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import { ToastProvider } from '../../ui/Toast.jsx';
import ActionsDemo from './ActionsDemo.jsx';
import ChoicesDemo from './ChoicesDemo.jsx';
import FeedbackDemo from './FeedbackDemo.jsx';
import FormExample from './FormExample.jsx';
import FormsDemo from './FormsDemo.jsx';
import OverlaysDemo from './OverlaysDemo.jsx';
import StructureDemo from './StructureDemo.jsx';
import SurfacesDemo from './SurfacesDemo.jsx';
import SwappedDemo from './SwappedDemo.jsx';
import TokensDemo from './TokensDemo.jsx';
import './StyleGuide.css';

// Dev-only page at /styleguide (main.jsx leaves it out of production builds): every src/ui component in every
// state, for checking the themes (COLOUR button), phones, keyboard and screen readers in one place.

const PARTS = [
  { id: 'tokens', label: 'Tokens', Part: TokensDemo },
  { id: 'actions', label: 'Actions', Part: ActionsDemo },
  { id: 'forms', label: 'Forms', Part: FormsDemo },
  { id: 'choices', label: 'Choices', Part: ChoicesDemo },
  { id: 'form-example', label: 'A whole form', Part: FormExample },
  { id: 'surfaces', label: 'Surfaces', Part: SurfacesDemo },
  { id: 'feedback', label: 'Feedback', Part: FeedbackDemo },
  { id: 'overlays', label: 'Overlays', Part: OverlaysDemo },
  { id: 'structure', label: 'Structure', Part: StructureDemo },
  { id: 'swapped', label: 'Swapped area', Part: SwappedDemo },
];

export default function StyleGuidePage() {
  return (
    <ToastProvider>
      <div className="container sg">
        <PageHeader
          eyebrow={<><b>DEV</b> · SRC/UI</>}
          title="Style guide"
          description="Every shared component in every state. Switch themes with the COLOUR button in the corner, then try it with a keyboard, a screen reader and a phone."
        />
        <nav className="sg-toc" aria-label="Style guide parts">
          {PARTS.map((part, i) => (
            <Button key={part.id} variant="ghost" size="s" to={`#${part.id}`}>
              {String(i + 1).padStart(2, '0')} {part.label}
            </Button>
          ))}
        </nav>
        {PARTS.map(({ id, Part }, i) => (
          <div key={id} id={id} className="sg-part">
            <Part number={String(i + 1).padStart(2, '0')} />
          </div>
        ))}
      </div>
    </ToastProvider>
  );
}
