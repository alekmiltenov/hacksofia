import { useEventContent } from '../hooks/useEventContent.jsx';
import './Banner.css';

// The organizers' announcement above the nav. Nothing is shown while there isn't one.
export default function Banner() {
  const { banner } = useEventContent();
  return banner && <p className="site-banner font-mono">{banner}</p>;
}
