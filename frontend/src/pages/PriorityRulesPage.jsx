import React from 'react';
import { useApp } from '../context/AppContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { AppNavbar, PublicRulesNavbar } from '../components/Navbar';
import { PriorityBadge } from '../components/PriorityBadge';
import { AccordionList } from '../components/Accordion';

const RULES_FAQ_ITEMS = [
  {
    id: 'rules-faq-1',
    question: 'Why was someone who came after me called first?',
    answer:
      'Their medical condition was more urgent. Patients with critical symptoms or dangerous vital signs are always seen right away.',
  },
  {
    id: 'rules-faq-2',
    question: 'Can my place change while I wait?',
    answer:
      'Yes. If you feel worse while waiting, tell the nurse immediately. Your vitals will be rechecked and you will be reassessed.',
  },
  {
    id: 'rules-faq-3',
    question: "Does the score replace the doctor's decision?",
    answer:
      'No. The clinical priority score only sets the waiting order. Your doctor reviews everything and makes all medical decisions.',
  },
  {
    id: 'rules-faq-4',
    question: 'What if the doctor steps away?',
    answer:
      "The waiting-room board clearly shows the doctor's status and expected return time. Your queue order stays exactly the same.",
  },
  {
    id: 'rules-faq-5',
    question: 'Is my information private?',
    answer:
      'Yes. The public waiting-room board shows only your name or token number and queue position. Your symptoms, vitals, and documents stay private with the care team.',
  },
];

export function PriorityRulesPage() {
  useDocumentTitle('Priority Queue Rules | Rural Health Tele-Triage');
  const { isAuthenticatedVerified } = useApp();

  const bodyContent = (
    <div className="max-w-5xl mx-auto space-y-14 pb-12">
      {/* Hero Heading */}
      <section className="text-center max-w-2xl mx-auto pt-4">
        <PriorityBadge variant="purple" className="mb-4">Patient Guide</PriorityBadge>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-ink">
          Priority Queue Rules
        </h1>
        <p className="mt-4 text-base sm:text-lg text-zinc-600 leading-relaxed">
          Patients are called by how urgently they need care, not only by when they arrived.
        </p>
      </section>

      {/* 3 Priority Cards */}
      <section aria-labelledby="priority-levels-heading">
        <h2 id="priority-levels-heading" className="text-xl font-bold mb-5">
          Priority Levels
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="surface-card p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <PriorityBadge variant="p1" className="mb-4">
                P1 Critical &bull; Score 70&ndash;100
              </PriorityBadge>
              <h3 className="text-lg font-bold text-ink">Immediate Care</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Possible emergency. Patients in this level are called straight away ahead of everyone else in the waiting room.
              </p>
            </div>
          </div>

          <div className="surface-card p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <PriorityBadge variant="p2" className="mb-4">
                P2 Moderate &bull; Score 40&ndash;69
              </PriorityBadge>
              <h3 className="text-lg font-bold text-ink">Urgent Care Soon</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Needs care soon for symptoms such as high fever or persistent pain. Called right after all P1 patients are seen.
              </p>
            </div>
          </div>

          <div className="surface-card p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <PriorityBadge variant="p3" className="mb-4">
                P3 Stable &bull; Score 0&ndash;39
              </PriorityBadge>
              <h3 className="text-lg font-bold text-ink">Routine Care</h3>
              <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                Routine visits, mild symptoms, and follow-up checkups. Called in order of arrival once urgent cases are attended.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* What Affects Your Priority */}
      <section aria-labelledby="what-affects-heading">
        <h2 id="what-affects-heading" className="text-xl font-bold mb-5">
          What affects your priority
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="surface-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              01 &bull; Measurements
            </div>
            <h3 className="text-base font-bold text-ink">Vital signs</h3>
            <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
              Your heart rate, body temperature, and blood pressure checked by the nurse at the intake desk.
            </p>
          </div>

          <div className="surface-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              02 &bull; How You Feel
            </div>
            <h3 className="text-base font-bold text-ink">Symptoms told to the nurse</h3>
            <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
              Any discomfort, chest pain, breathing trouble, dizziness, or sudden worsening that you or your family share.
            </p>
          </div>

          <div className="surface-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              03 &bull; Medical History
            </div>
            <h3 className="text-base font-bold text-ink">Medical documents brought</h3>
            <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
              Previous prescriptions, lab test reports, or referral slips scanned during check-in.
            </p>
          </div>

          <div className="surface-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              04 &bull; Fairness
            </div>
            <h3 className="text-base font-bold text-ink">Waiting time</h3>
            <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
              Within the same priority level, patients who have been waiting longer rank higher and are called first.
            </p>
          </div>
        </div>
      </section>

      {/* 4-Step How the Queue Works Timeline */}
      <section aria-labelledby="how-queue-works-heading">
        <h2 id="how-queue-works-heading" className="text-xl font-bold mb-5">
          How the queue works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="surface-card p-6">
            <div className="font-mono text-xs font-bold text-lavender-hover mb-2">STEP 1</div>
            <h3 className="text-base font-bold text-ink">Check-in</h3>
            <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
              The nurse records your vital signs, listens to your symptoms, and scans any medical documents you brought.
            </p>
          </div>

          <div className="surface-card p-6">
            <div className="font-mono text-xs font-bold text-lavender-hover mb-2">STEP 2</div>
            <h3 className="text-base font-bold text-ink">Priority score</h3>
            <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
              A clinical priority score from 0 to 100 is assigned based on your medical urgency.
            </p>
          </div>

          <div className="surface-card p-6">
            <div className="font-mono text-xs font-bold text-lavender-hover mb-2">STEP 3</div>
            <h3 className="text-base font-bold text-ink">Queue placement</h3>
            <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
              You are placed by priority level first (P1, P2, P3), then by arrival time within the same level.
            </p>
          </div>

          <div className="surface-card p-6">
            <div className="font-mono text-xs font-bold text-lavender-hover mb-2">STEP 4</div>
            <h3 className="text-base font-bold text-ink">Your turn</h3>
            <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
              Your name or token number is shown on the waiting-room board as soon as the doctor is ready for you.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section aria-labelledby="rules-faq-heading">
        <h2 id="rules-faq-heading" className="text-xl font-bold mb-5">
          Common questions
        </h2>
        <AccordionList items={RULES_FAQ_ITEMS} />
      </section>
    </div>
  );

  if (isAuthenticatedVerified) {
    return (
      <>
        <AppNavbar activeNav="rules" />
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {bodyContent}
        </main>
      </>
    );
  }

  return (
    <>
      <PublicRulesNavbar />
      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        {bodyContent}
      </main>
    </>
  );
}
