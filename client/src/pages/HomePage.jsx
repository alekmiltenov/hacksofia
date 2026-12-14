import HalftoneHero from '../components/HalftoneHero/HalftoneHero.jsx';
import Ticker from '../components/Ticker.jsx';
import FactsBand from '../components/FactsBand.jsx';
import Sponsors from '../components/Sponsors.jsx';
import TeamsHall from '../components/TeamsHall.jsx';
import RegisterTicket from '../components/RegisterTicket.jsx';
import LeaderboardCall from '../components/LeaderboardCall.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import { scrollBehavior } from '../utils/seeded.js';

// The landing page, top to bottom (the FAQ is in the footer). Reorder or remove sections here.
// .mix-alt marks the sections that swap to the ink colour in the mixed black & white themes.
export default function HomePage() {
  const scrollToRegister = () => document.getElementById('register')?.scrollIntoView({ behavior: scrollBehavior() });
  return (
    <>
      <HalftoneHero onRegisterClick={scrollToRegister} />
      <Ticker />
      <LeaderboardCall />
      <FactsBand />
      <HowItWorks />
      <div className="mix-alt">
        <Sponsors />
      </div>
      <TeamsHall />
      <div className="mix-alt">
        <RegisterTicket />
      </div>
    </>
  );
}
