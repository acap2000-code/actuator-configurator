"use client";

import {
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { supabase } from "@/lib/supabaseClient";

type ApplicationType =
  | "humanoid-joint"
  | "robotic-arm"
  | "mobile-robot"
  | "industrial-automation"
  | "other";

type EnvironmentType = "indoor" | "outdoor" | "harsh";

type PriorityType = "torque-density" | "backdrivability" | "precision" | "cost";

interface RequirementFormState {
  torqueNm: string;
  maxSpeedRpm: string;
  outerDiameterMm: string;
  applicationType: ApplicationType;
  environment: EnvironmentType;
  priority: PriorityType;
}

interface ActuatorModel {
  id: string;
  name: string;
  ratedTorqueNm: number;
  peakTorqueNm: number;
  maxSpeedRpm: number;
  outerDiameterMm: number;
  torqueDensityScore: number;
  backdrivabilityScore: number;
  precisionScore: number;
  costScore: number;
  notes: string;
}

interface RecommendationResult {
  model: ActuatorModel;
  score: number;
  explanation: string;
}

const ACTUATORS: ActuatorModel[] = [
  {
    id: "rm-10",
    name: "RM-10",
    ratedTorqueNm: 12,
    peakTorqueNm: 25,
    maxSpeedRpm: 120,
    outerDiameterMm: 80,
    torqueDensityScore: 6,
    backdrivabilityScore: 9,
    precisionScore: 8,
    costScore: 8,
    notes:
      "Highly backdrivable, compact package ideal for wrist and small humanoid joints.",
  },
  {
    id: "rm-25",
    name: "RM-25",
    ratedTorqueNm: 35,
    peakTorqueNm: 70,
    maxSpeedRpm: 80,
    outerDiameterMm: 120,
    torqueDensityScore: 8,
    backdrivabilityScore: 7,
    precisionScore: 9,
    costScore: 6,
    notes:
      "Balanced torque density and precision for elbow / knee humanoid joints and collaborative arms.",
  },
  {
    id: "rm-50",
    name: "RM-50",
    ratedTorqueNm: 70,
    peakTorqueNm: 140,
    maxSpeedRpm: 60,
    outerDiameterMm: 165,
    torqueDensityScore: 9,
    backdrivabilityScore: 6,
    precisionScore: 8,
    costScore: 5,
    notes:
      "High-torque drive for hip joints, large manipulators, and industrial automation axes.",
  },
];

function computeRecommendation(
  requirements: RequirementFormState
): RecommendationResult | null {
  const torque = Number(requirements.torqueNm || 0);
  const speed = Number(requirements.maxSpeedRpm || 0);
  const od = Number(requirements.outerDiameterMm || 0);

  if (!torque || !speed || !od) return null;

  return (
    ACTUATORS.map((model) => {
      const torqueRatio = torque / model.ratedTorqueNm;
      const speedRatio = speed / model.maxSpeedRpm;
      const odRatio = od / model.outerDiameterMm;

      let score = 100;

      if (torqueRatio > 1) {
        score -= (torqueRatio - 1) * 40;
      } else {
        score -= (1 - torqueRatio) * 10;
      }

      if (speedRatio > 1) {
        score -= (speedRatio - 1) * 25;
      } else {
        score -= (1 - speedRatio) * 6;
      }

      if (odRatio < 1) {
        score += (1 - odRatio) * 4;
      } else {
        score -= (odRatio - 1) * 30;
      }

      switch (requirements.priority) {
        case "torque-density":
          score += model.torqueDensityScore * 2.5;
          break;
        case "backdrivability":
          score += model.backdrivabilityScore * 2.5;
          break;
        case "precision":
          score += model.precisionScore * 2.5;
          break;
        case "cost":
          score += model.costScore * 2.5;
          break;
        default:
          break;
      }

      if (requirements.environment === "harsh" && model.name === "RM-10") {
        score -= 8;
      }

      const clampedScore = Math.max(0, Math.min(100, score));

      const explanationParts: string[] = [];
      if (torqueRatio <= 1.1) {
        explanationParts.push(
          `Rated torque (${model.ratedTorqueNm} Nm) aligns with your ${torque.toFixed(
            1
          )} Nm requirement.`
        );
      } else {
        explanationParts.push(
          "Your torque requirement exceeds the rated torque; consider derating or moving to a higher-torque stage."
        );
      }
      if (speedRatio <= 1.1) {
        explanationParts.push(
          `Speed capability (${model.maxSpeedRpm} rpm) is compatible with your ${speed.toFixed(
            0
          )} rpm target.`
        );
      }
      if (odRatio >= 1) {
        explanationParts.push(
          "This model slightly challenges your outer diameter constraint; mechanical packaging review is recommended."
        );
      } else {
        explanationParts.push(
          `Package diameter (${model.outerDiameterMm} mm) fits within your ${od.toFixed(
            0
          )} mm constraint.`
        );
      }

      const explanation = explanationParts.join(" ");

      return { model, score: clampedScore, explanation };
    }).sort((a, b) => b.score - a.score)[0] || null
  );
}

export default function Home() {
  const [form, setForm] = useState<RequirementFormState>({
    torqueNm: "",
    maxSpeedRpm: "",
    outerDiameterMm: "",
    applicationType: "humanoid-joint",
    environment: "indoor",
    priority: "torque-density",
  });

  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [recommendation, setRecommendation] = useState<RecommendationResult | null>(
    null
  );
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSuccess, setLeadSuccess] = useState(false);
  const [leadForm, setLeadForm] = useState({
    name: "",
    email: "",
    company: "",
  });

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleLeadChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setLeadForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const rec = computeRecommendation(form);
    setRecommendation(rec);
    setHasSubmitted(true);
  };

  const handleLeadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setLeadError(
        "Supabase is not configured. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    setLeadSubmitting(true);
    setLeadError(null);

    const { error } = await supabase.from("leads").insert({
      name: leadForm.name,
      email: leadForm.email,
      company: leadForm.company,
      application_type: form.applicationType,
      environment: form.environment,
      priority: form.priority,
      torque_nm: Number(form.torqueNm || 0),
      max_speed_rpm: Number(form.maxSpeedRpm || 0),
      outer_diameter_mm: Number(form.outerDiameterMm || 0),
      recommended_model: recommendation?.model.name ?? null,
      match_score: recommendation?.score ?? null,
      source: "actuator-configurator",
    });

    if (error) {
      setLeadError(error.message || "Failed to submit. Please try again.");
      setLeadSubmitting(false);
      return;
    }

    setLeadSubmitting(false);
    setLeadSuccess(true);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-black to-slate-900 text-zinc-50">
      <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-10 px-6 py-10 md:flex-row md:items-stretch md:py-16">
        <section className="flex-1 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1 text-xs font-medium text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Resolved Motion · Actuator Configurator
          </div>
          <div className="space-y-4">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl md:text-5xl">
              Configure the right{" "}
              <span className="bg-gradient-to-r from-emerald-400 to-sky-400 bg-clip-text text-transparent">
                cycloidal actuator
              </span>
            </h1>
            <p className="max-w-xl text-sm text-zinc-400 sm:text-base">
              Describe your joint requirements and environment. The configurator will
              match you to the closest Resolved Motion actuator for high-precision
              humanoid and robotic systems.
            </p>
          </div>
          <div className="hidden rounded-2xl border border-zinc-800/80 bg-gradient-to-br from-zinc-900/80 via-zinc-950 to-slate-900/80 px-6 py-6 md:block">
            <div className="space-y-4 text-sm text-zinc-400">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-zinc-500">
                Design intent
              </p>
              <p>
                This tool is tuned for{" "}
                <span className="font-semibold text-zinc-100">
                  high-torque, low-backlash cycloidal drives
                </span>{" "}
                used in humanoid joints, collaborative arms, and precision robotics.
              </p>
              <p>
                Start with a quick requirement pass. The next step will surface a
                recommended model, match score, and comparison across the current
                Resolved Motion portfolio.
              </p>
            </div>
          </div>
        </section>

        <section className="flex-1">
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border border-zinc-800/90 bg-zinc-950/80 p-6 shadow-[0_0_0_1px_rgba(15,23,42,0.6)] backdrop-blur sm:p-7"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-medium text-zinc-50 sm:text-xl">
                Input your requirements
              </h2>
              <p className="text-xs text-zinc-500 sm:text-sm">
                All fields are approximate engineering targets rather than hard limits.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="torqueNm"
                  className="flex items-center justify-between text-xs font-medium text-zinc-300"
                >
                  <span>Required torque</span>
                  <span className="font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                    Nm
                  </span>
                </label>
                <input
                  id="torqueNm"
                  name="torqueNm"
                  type="number"
                  min={0}
                  step={0.1}
                  value={form.torqueNm}
                  onChange={handleChange}
                  required
                  placeholder="e.g. 45"
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="maxSpeedRpm"
                  className="flex items-center justify-between text-xs font-medium text-zinc-300"
                >
                  <span>Max speed</span>
                  <span className="font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                    RPM
                  </span>
                </label>
                <input
                  id="maxSpeedRpm"
                  name="maxSpeedRpm"
                  type="number"
                  min={0}
                  step={1}
                  value={form.maxSpeedRpm}
                  onChange={handleChange}
                  required
                  placeholder="e.g. 60"
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="outerDiameterMm"
                  className="flex items-center justify-between text-xs font-medium text-zinc-300"
                >
                  <span>Form factor constraint</span>
                  <span className="font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                    Outer Ø (mm)
                  </span>
                </label>
                <input
                  id="outerDiameterMm"
                  name="outerDiameterMm"
                  type="number"
                  min={0}
                  step={1}
                  value={form.outerDiameterMm}
                  onChange={handleChange}
                  required
                  placeholder="e.g. 120"
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="applicationType"
                  className="text-xs font-medium text-zinc-300"
                >
                  Application type
                </label>
                <select
                  id="applicationType"
                  name="applicationType"
                  value={form.applicationType}
                  onChange={handleChange}
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                >
                  <option value="humanoid-joint">Humanoid robot joint</option>
                  <option value="robotic-arm">Robotic arm</option>
                  <option value="mobile-robot">Mobile robot</option>
                  <option value="industrial-automation">Industrial automation</option>
                  <option value="other">Other / experimental</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="environment"
                  className="text-xs font-medium text-zinc-300"
                >
                  Environment
                </label>
                <select
                  id="environment"
                  name="environment"
                  value={form.environment}
                  onChange={handleChange}
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                >
                  <option value="indoor">Indoor, controlled</option>
                  <option value="outdoor">Outdoor</option>
                  <option value="harsh">Harsh / industrial</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="priority"
                  className="text-xs font-medium text-zinc-300"
                >
                  Primary design priority
                </label>
                <select
                  id="priority"
                  name="priority"
                  value={form.priority}
                  onChange={handleChange}
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                >
                  <option value="torque-density">Torque density</option>
                  <option value="backdrivability">Backdrivability</option>
                  <option value="precision">Precision</option>
                  <option value="cost">Cost</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <p className="text-[11px] text-zinc-500">
                Values can be refined later. This is a first-pass sizing tool.
              </p>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
              >
                Run configuration
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-900" />
              </button>
            </div>

            {hasSubmitted && recommendation && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-[11px] text-emerald-200">
                Configuration run complete. Scroll to review the recommended model,
                match score, and portfolio comparison.
              </div>
            )}
          </form>
        </section>
      </main>

      {hasSubmitted && recommendation && (
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 pb-16">
          <div className="grid gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.1fr)]">
            <div className="space-y-4 rounded-2xl border border-zinc-800/80 bg-zinc-950/80 p-6">
              <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-zinc-400">
                Recommended configuration
              </h2>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <p className="text-xs font-mono uppercase tracking-[0.2em] text-emerald-400">
                    Best fit actuator
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-zinc-50">
                    {recommendation.model.name}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    {recommendation.model.notes}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <p className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-500">
                    Match score
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-semibold text-emerald-400">
                      {Math.round(recommendation.score)}
                    </span>
                    <span className="text-xs text-zinc-500">/ 100</span>
                  </div>
                  <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400"
                      style={{
                        width: `${Math.max(
                          10,
                          Math.min(100, recommendation.score)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
              <dl className="mt-4 grid gap-3 text-xs text-zinc-300 sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    Rated torque
                  </dt>
                  <dd className="mt-1 font-mono text-sm">
                    {recommendation.model.ratedTorqueNm.toFixed(1)}{" "}
                    <span className="text-zinc-500">Nm</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    Max speed
                  </dt>
                  <dd className="mt-1 font-mono text-sm">
                    {recommendation.model.maxSpeedRpm.toFixed(0)}{" "}
                    <span className="text-zinc-500">rpm</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    Outer diameter
                  </dt>
                  <dd className="mt-1 font-mono text-sm">
                    {recommendation.model.outerDiameterMm.toFixed(0)}{" "}
                    <span className="text-zinc-500">mm</span>
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs leading-relaxed text-zinc-300">
                {recommendation.explanation}
              </p>
            </div>

            <div className="space-y-4 rounded-2xl border border-zinc-800/80 bg-zinc-950/80 p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-50">
                    Request a sample or discuss this configuration
                  </h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    Share a contact and Resolved Motion will follow up with sizing
                    validation, CAD, and lead time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsLeadModalOpen(true);
                    setLeadSuccess(false);
                    setLeadError(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                >
                  Request a sample
                </button>
              </div>
              <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950/80 p-3 text-[11px] text-zinc-400">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                  Snapshot of your requirement
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <p>
                    <span className="text-zinc-500">Torque:</span> {form.torqueNm} Nm ·{" "}
                    <span className="text-zinc-500">Speed:</span> {form.maxSpeedRpm} rpm
                  </p>
                  <p>
                    <span className="text-zinc-500">Outer Ø:</span>{" "}
                    {form.outerDiameterMm} mm ·{" "}
                    <span className="text-zinc-500">Priority:</span> {form.priority}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-950/80">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3">
              <h2 className="text-sm font-semibold text-zinc-50">
                Portfolio comparison against your requirements
              </h2>
              <p className="text-[11px] text-zinc-500">
                Highlighted row indicates the current recommendation.
              </p>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="min-w-full border-separate border-spacing-0 text-xs">
                <thead className="bg-zinc-950/80 text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                  <tr>
                    <th className="sticky left-0 z-10 border-b border-zinc-800 bg-zinc-950/90 px-4 py-2 text-left">
                      Model
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Rated torque (Nm)
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Max speed (rpm)
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Outer Ø (mm)
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Torque density
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Backdrivability
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Precision
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Cost
                    </th>
                    <th className="border-b border-zinc-800 px-4 py-2 text-left">
                      Match score
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ACTUATORS.map((model) => {
                    const isRecommended = recommendation.model.id === model.id;
                    const baseClass = isRecommended
                      ? "bg-emerald-500/5"
                      : "bg-transparent";
                    return (
                      <tr key={model.id} className={baseClass}>
                        <td className="sticky left-0 z-10 border-b border-zinc-800 bg-zinc-950/90 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-200">
                          {model.name}
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2 text-zinc-200">
                          {model.ratedTorqueNm.toFixed(1)}
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2 text-zinc-200">
                          {model.maxSpeedRpm.toFixed(0)}
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2 text-zinc-200">
                          {model.outerDiameterMm.toFixed(0)}
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2">
                          {model.torqueDensityScore}/10
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2">
                          {model.backdrivabilityScore}/10
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2">
                          {model.precisionScore}/10
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2">
                          {model.costScore}/10
                        </td>
                        <td className="border-b border-zinc-800 px-4 py-2 text-zinc-100">
                          {isRecommended ? Math.round(recommendation.score) : "–"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {isLeadModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-50">
                  Request a sample / follow-up
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Leave a contact and a Resolved Motion engineer will reach out with
                  next steps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLeadModalOpen(false)}
                className="rounded-full p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <span className="sr-only">Close</span>×
              </button>
            </div>

            <form onSubmit={handleLeadSubmit} className="mt-4 space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="lead-name"
                  className="text-xs font-medium text-zinc-300"
                >
                  Name
                </label>
                <input
                  id="lead-name"
                  name="name"
                  type="text"
                  required
                  value={leadForm.name}
                  onChange={handleLeadChange}
                  className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="lead-email"
                  className="text-xs font-medium text-zinc-300"
                >
                  Work email
                </label>
                <input
                  id="lead-email"
                  name="email"
                  type="email"
                  required
                  value={leadForm.email}
                  onChange={handleLeadChange}
                  className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="lead-company"
                  className="text-xs font-medium text-zinc-300"
                >
                  Company / lab
                </label>
                <input
                  id="lead-company"
                  name="company"
                  type="text"
                  required
                  value={leadForm.company}
                  onChange={handleLeadChange}
                  className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-50 outline-none ring-0 transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              {leadError && (
                <p className="text-[11px] text-red-400">{leadError}</p>
              )}
              {leadSuccess && (
                <p className="text-[11px] text-emerald-300">
                  Received. A Resolved Motion engineer will follow up shortly.
                </p>
              )}

              <div className="mt-3 flex items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={leadSubmitting}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {leadSubmitting ? "Submitting…" : "Submit request"}
                </button>
                <p className="text-[10px] text-zinc-500">
                  Basic sizing data and the recommended model will be included with
                  your request.
                </p>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

