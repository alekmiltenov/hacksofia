import HalftoneHero from '../components/HalftoneHero/HalftoneHero.jsx';
import Ticker from '../components/Ticker.jsx';
import FactsBand from '../components/FactsBand.jsx';
import Sponsors from '../components/Sponsors.jsx';
import TeamsHall from '../components/TeamsHall.jsx';
import RegisterTicket from '../components/RegisterTicket.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import Faq from '../components/Faq.jsx';

// The landing page, top to bottom. Reorder or remove sections here.
// .mix-alt marks the sections that swap to the ink colour in the mixed black & white themes.
export default function HomePage() {
  const scrollToRegister = () => document.getElementById('register')?.scrollIntoView({ behavior: 'smooth' });
  return (
    <>
      <HalftoneHero onRegisterClick={scrollToRegister} />
      <Ticker />
      <FactsBand />
      <HowItWorks />
      <div className="mix-alt">
        <Sponsors />
      </div>
      <TeamsHall />
      <RegisterTicket />
      <div className="mix-alt">
        <Faq />
      </div>
    </>
  );
}
