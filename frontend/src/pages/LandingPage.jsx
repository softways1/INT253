import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { LandingNavbar } from '../components/Navbar';
import { PriorityBadge } from '../components/PriorityBadge';
import { AccordionList } from '../components/Accordion';
import { BrandIcon } from '../components/BrandIcon';

const LANDING_FAQ_ITEMS = [
  {
    id: 'landing-faq-1',
    question: 'Does each clinic get its own private patient queue?',
    answer:
      'Yes. Every verified clinic account manages its own isolated queue, doctor presence state, and unique shareable waiting-room TV link.',
  },
  {
    id: 'landing-faq-2',
    question: 'What happens if the clinic internet slows down or has no external API key?',
    answer:
      'The system automatically runs a local clinical acuity evaluation and local OCR fallback so nurse registration and doctor queue sorting never stop.',
  },
  {
    id: 'landing-faq-3',
    question: 'Do patients on the waiting-room TV see private medical notes?',
    answer:
      'No. The public waiting-room display only shares queue position, patient name or token number, priority level badge, and waiting duration.',
  },
];

export function LandingPage() {
  useDocumentTitle('Rural Health Tele-Triage | Priority Queue & Patient Care');
  const { isAuthenticatedVerified } = useApp();

  return (
    <>
      <LandingNavbar isAuthenticatedVerified={isAuthenticatedVerified} />

      {/* HERO SECTION */}
      <section className="relative pt-16 sm:pt-24 pb-20 sm:pb-28 px-4 overflow-hidden">
        <div className="corner-tiles corner-tiles--left" aria-hidden="true">
          <div className="corner-tile" />
          <div className="corner-tile corner-tile--ghost" />
          <div className="corner-tile corner-tile--ghost" />
          <div className="corner-tile" />
        </div>
        <div className="corner-tiles corner-tiles--right" aria-hidden="true">
          <div className="corner-tile corner-tile--ghost" />
          <div className="corner-tile" />
          <div className="corner-tile" />
          <div className="corner-tile corner-tile--ghost" />
        </div>

        <div className="max-w-4xl mx-auto text-center relative z-10">
          <h1 className="hero-title mx-auto max-w-3xl">
            Care That Reaches <span className="hero-highlight">Every</span> Patient, Fast
          </h1>

          <p className="mt-6 text-base sm:text-lg text-zinc-600 max-w-xl mx-auto leading-relaxed">
            Priority triage, handwritten slip reading, and a calm live waiting-room board crafted for rural clinics and primary health centers.
          </p>

          <div className="mt-8 flex items-center justify-center gap-3 flex-wrap">
            <Link to="/priority-rules/" className="btn-pill btn-pill--black btn-pill--lg">
              How Priority Works
            </Link>
            {isAuthenticatedVerified ? (
              <Link to="/doctor/" className="btn-pill btn-pill--purple btn-pill--lg">
                Open Clinic Console
              </Link>
            ) : (
              <Link to="/signin/" className="btn-pill btn-pill--purple btn-pill--lg">
                Clinic Staff Sign In
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* EDITORIAL NOTE ABOUT RURALHEALTH */}
      <section id="mission" className="px-4 pb-16 sm:pb-20">
        <div className="max-w-5xl mx-auto space-y-6">
          <article className="surface-card surface-card--lg p-7 sm:p-11">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-3">
                <PriorityBadge variant="purple">Why RuralHealth Exists</PriorityBadge>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink leading-snug">
                  When every minute counts, arrival order is never enough.
                </h2>
                <div className="flex items-center gap-2 pt-2 flex-wrap">
                  <PriorityBadge variant="p1">Urgency First</PriorityBadge>
                  <PriorityBadge variant="p2">Wait-Time Fair</PriorityBadge>
                  <PriorityBadge variant="p3">Calm Clarity</PriorityBadge>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4 text-sm sm:text-[15px] text-zinc-600 leading-relaxed">
                <p>
                  In rural outpatient clinics and primary health centers, dozens of families arrive before dawn&mdash;some for routine checkups, others silently carrying acute chest pain, dangerously high blood pressure, or severe fever. Traditional paper token registers treat every visit as identical, leaving critical patients waiting while staff juggle clipboards.
                </p>
                <p>
                  <strong className="text-ink font-semibold">RuralHealth</strong> turns check-in into a calm, structured clinical safety net. At the nurse desk, routine vitals, spoken symptoms, and photos of previous medical slips are evaluated together into a transparent 0&ndash;100 clinical priority score. Urgent cases move straight to the top of the doctor&apos;s queue in real time, while patients in the same tier advance fairly by how long they have waited.
                </p>
                <p>
                  Meanwhile, the waiting-room board keeps every family informed&mdash;showing live call order, approximate consultation pace, and whether the doctor has stepped out for emergency ward rounds&mdash;without ever exposing private medical notes.
                </p>
              </div>
            </div>
          </article>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="surface-card p-6 sm:p-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Built for Real OPDs
              </div>
              <h3 className="text-base font-bold text-ink">Zero guesswork at triage</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Clear P1 Critical, P2 Moderate, and P3 Stable levels help nurses and physicians spot deteriorating vitals the moment a patient checks in.
              </p>
            </div>

            <div className="surface-card p-6 sm:p-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Dignity in the Waiting Room
              </div>
              <h3 className="text-base font-bold text-ink">Transparent, private boards</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Each clinic gets a shareable waiting-room TV screen showing only queue position, wait duration, and optional token numbers.
              </p>
            </div>

            <div className="surface-card p-6 sm:p-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Resilient by Design
              </div>
              <h3 className="text-base font-bold text-ink">Always ready when needed</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Built on Django with automatic local acuity scoring and isolated hospital queues so busy clinics keep moving even on patchy connections.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3-STEP HOW IT WORKS */}
      <section id="how-it-works" className="px-4 py-14 sm:py-18">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <PriorityBadge variant="purple" className="mb-3">How It Works</PriorityBadge>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              From registration desk to doctor room in seconds
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="surface-card p-7">
              <div className="font-mono text-xs font-bold text-lavender-hover mb-3">STEP 01</div>
              <h3 className="text-lg font-bold">Nurse records vitals &amp; slips</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Enter pulse, BP, temperature, spoken symptoms, and attach photos of previous prescriptions or lab notes.
              </p>
            </div>
            <div className="surface-card p-7">
              <div className="font-mono text-xs font-bold text-lavender-hover mb-3">STEP 02</div>
              <h3 className="text-lg font-bold">Clinical priority score calculated</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Each patient receives a 0&ndash;100 urgency score and is placed in P1, P2, or P3 with wait-time ordering inside their tier.
              </p>
            </div>
            <div className="surface-card p-7">
              <div className="font-mono text-xs font-bold text-lavender-hover mb-3">STEP 03</div>
              <h3 className="text-lg font-bold">Doctor &amp; TV board update live</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                The doctor console highlights urgent arrivals immediately while the waiting-room screen keeps patients calmly informed.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* STATS STRIP */}
      <section className="px-4 py-10">
        <div className="max-w-5xl mx-auto surface-card p-7 sm:p-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
            <div>
              <div className="font-heading text-3xl sm:text-4xl font-bold text-ink">&lt; 3 sec</div>
              <div className="text-xs text-zinc-500 mt-1">Real-time queue broadcast</div>
            </div>
            <div>
              <div className="font-heading text-3xl sm:text-4xl font-bold text-ink">0 &ndash; 100</div>
              <div className="text-xs text-zinc-500 mt-1">Structured urgency scale</div>
            </div>
            <div>
              <div className="font-heading text-3xl sm:text-4xl font-bold text-ink">3 Tiers</div>
              <div className="text-xs text-zinc-500 mt-1">P1 Critical, P2 Moderate, P3 Stable</div>
            </div>
            <div>
              <div className="font-heading text-3xl sm:text-4xl font-bold text-ink">100%</div>
              <div className="text-xs text-zinc-500 mt-1">Isolated hospital workspaces</div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ ACCORDION */}
      <section id="faq" className="px-4 py-16 sm:py-20">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <PriorityBadge variant="purple" className="mb-3">Questions</PriorityBadge>
            <h2 className="text-3xl font-bold tracking-tight">Frequently asked questions</h2>
          </div>

          <AccordionList items={LANDING_FAQ_ITEMS} />
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-zinc-200/80 bg-white/70 px-4 py-8 mt-auto">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-2.5 font-heading font-semibold text-ink">
            <BrandIcon size={13} className="w-6 h-6 rounded-lg" />
            <span>Rural Health Tele-Triage</span>
          </div>
          <div className="flex items-center gap-5 flex-wrap">
            <Link to="/priority-rules/" className="hover:text-ink transition-colors">
              Priority Queue Rules
            </Link>
            <Link to="/signin/" className="hover:text-ink transition-colors">
              Sign In
            </Link>
            <Link to="/signup/" className="hover:text-ink transition-colors">
              Sign Up
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
