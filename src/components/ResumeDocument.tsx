import { forwardRef, useCallback, useState } from "react";
import type { TailoredResume, ResumeExperience, ResumeEducation } from "@/lib/types";
import { Plus, X, Trash2, Scissors, Loader2 } from "lucide-react";
import { BULLET_LIMIT, BULLET_WARN, bulletCharCount } from "@/lib/sanitizeResume";

interface Props {
  resume: TailoredResume;
  onChange?: (next: TailoredResume) => void;
  editable?: boolean;
  /** Optional AI trim handler invoked when the user clicks the per-bullet Trim button. */
  onTrim?: (roleIndex: number, bulletIndex: number) => Promise<void> | void;
}

/** contentEditable span — uses onBlur to avoid caret jumps. */
function Editable({
  value,
  onCommit,
  className = "",
  placeholder,
  as: Tag = "span",
  multiline = false,
}: {
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  placeholder?: string;
  as?: "span" | "div";
  multiline?: boolean;
}) {
  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLElement>) => {
      const next = (multiline ? e.currentTarget.innerText : e.currentTarget.textContent ?? "").trim();
      if (next !== value) onCommit(next);
    },
    [value, onCommit, multiline],
  );
  return (
    <Tag
      contentEditable
      suppressContentEditableWarning
      onBlur={handleBlur}
      data-placeholder={placeholder}
      className={`editable ${className}`}
    >
      {value}
    </Tag>
  );
}

const ResumeDocument = forwardRef<HTMLDivElement, Props>(({ resume, onChange, editable = false, onTrim }, ref) => {
  const [trimming, setTrimming] = useState<string | null>(null);
  const h = resume.header;
  const patch = (next: Partial<TailoredResume>) => onChange?.({ ...resume, ...next });
  const patchHeader = (next: Partial<typeof h>) => patch({ header: { ...h, ...next } });

  const updateExp = (i: number, next: Partial<ResumeExperience>) => {
    patch({ experience: resume.experience.map((e, idx) => (idx === i ? { ...e, ...next } : e)) });
  };
  const removeExp = (i: number) => patch({ experience: resume.experience.filter((_, idx) => idx !== i) });
  const addExp = () =>
    patch({
      experience: [
        ...resume.experience,
        { title: "New Role", company: "Company", start: "Jan 2024", end: "Present", bullets: ["Describe impact…"] },
      ],
    });

  const updateBullet = (ri: number, bi: number, text: string) => {
    updateExp(ri, { bullets: resume.experience[ri].bullets.map((b, i) => (i === bi ? text : b)) });
  };
  const removeBullet = (ri: number, bi: number) => {
    updateExp(ri, { bullets: resume.experience[ri].bullets.filter((_, i) => i !== bi) });
  };
  const addBullet = (ri: number) => {
    updateExp(ri, { bullets: [...resume.experience[ri].bullets, "New bullet…"] });
  };

  const updateEdu = (i: number, next: Partial<ResumeEducation>) => {
    patch({ education: resume.education.map((e, idx) => (idx === i ? { ...e, ...next } : e)) });
  };
  const removeEdu = (i: number) => patch({ education: resume.education.filter((_, idx) => idx !== i) });
  const addEdu = () =>
    patch({ education: [...resume.education, { degree: "Degree", school: "School", year: "2020" }] });

  // Editable wrapper helpers — fall back to plain text when not editable.
  const T = (value: string, onCommit: (v: string) => void, opts: { placeholder?: string; className?: string; as?: "span" | "div"; multiline?: boolean } = {}) =>
    editable ? (
      <Editable value={value} onCommit={onCommit} placeholder={opts.placeholder} className={opts.className} as={opts.as} multiline={opts.multiline} />
    ) : (
      <span className={opts.className}>{value}</span>
    );

  return (
    <div ref={ref} className="resume-print">
      <header className="r-header">
        <h1>{T(h.name, (v) => patchHeader({ name: v }), { placeholder: "Full name" })}</h1>
        {(h.title || editable) && (
          <div className="r-title">
            {T(h.title ?? "", (v) => patchHeader({ title: v || undefined }), { placeholder: "Headline / role" })}
          </div>
        )}
        <div className="r-contact">
          {([
            ["location", h.location] as const,
            ["email", h.email] as const,
            ["phone", h.phone] as const,
            ["linkedin", h.linkedin] as const,
            ["website", h.website] as const,
          ]).map(([k, v]) =>
            v || editable ? (
              <span key={k}>
                {T(v ?? "", (val) => patchHeader({ [k]: val || undefined } as Partial<typeof h>), { placeholder: k })}
              </span>
            ) : null,
          )}
        </div>
      </header>

      {(resume.summary || editable) && (
        <section>
          <h2>Summary</h2>
          <p className="r-para">
            {T(resume.summary ?? "", (v) => patch({ summary: v || undefined }), {
              placeholder: "Short executive summary…",
              as: "div",
              multiline: true,
            })}
          </p>
        </section>
      )}

      {(resume.experience.length > 0 || editable) && (
        <section>
          <h2>
            Experience
            {editable && (
              <button type="button" className="r-add" onClick={addExp} aria-label="Add role">
                <Plus className="h-3 w-3" />
              </button>
            )}
          </h2>
          {resume.experience.map((role, i) => (
            <div key={i} className="r-role group">
              <div className="r-role-head">
                <div className="r-role-left">
                  {T(role.title, (v) => updateExp(i, { title: v }), { placeholder: "Title" })}
                </div>
                <div className="r-role-right">
                  {T(role.start, (v) => updateExp(i, { start: v }), { placeholder: "Start" })}
                  {" – "}
                  {T(role.end, (v) => updateExp(i, { end: v }), { placeholder: "End" })}
                  {editable && (
                    <button type="button" className="r-remove" onClick={() => removeExp(i)} aria-label="Remove role">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
              {(role.company || role.location || editable) && (
                <div className="r-role-sub">
                  {T(role.company, (v) => updateExp(i, { company: v }), { placeholder: "Company" })}
                  {(role.location || editable) && (
                    <>
                      {" · "}
                      {T(role.location ?? "", (v) => updateExp(i, { location: v || undefined }), { placeholder: "Location" })}
                    </>
                  )}
                </div>
              )}
              <ul>
                {role.bullets.map((b, j) => {
                  const len = bulletCharCount(b);
                  const overflow = len > BULLET_WARN;
                  const warn = len > BULLET_LIMIT && len <= BULLET_WARN;
                  const trimKey = `${i}-${j}`;
                  const isTrimming = trimming === trimKey;
                  const handleTrimClick = async () => {
                    if (!onTrim || isTrimming) return;
                    setTrimming(trimKey);
                    try {
                      await onTrim(i, j);
                    } finally {
                      setTrimming((cur) => (cur === trimKey ? null : cur));
                    }
                  };
                  return (
                    <li key={j} className="group/bullet" data-overflow={overflow ? "true" : undefined}>
                      {T(b, (v) => updateBullet(i, j, v), { placeholder: "Bullet…", as: "span", multiline: true })}
                      {editable && (
                        <span
                          className={`r-bullet-count ${overflow ? "is-over" : warn ? "is-warn" : ""}`}
                          aria-hidden="true"
                        >
                          {len}/{BULLET_LIMIT}
                        </span>
                      )}
                      {editable && onTrim && overflow && (
                        <button
                          type="button"
                          className="r-bullet-trim"
                          onClick={handleTrimClick}
                          disabled={isTrimming}
                          aria-label="Trim bullet to one line"
                          title="Trim to ≤90 characters"
                        >
                          {isTrimming ? <Loader2 className="h-3 w-3 animate-spin" /> : <Scissors className="h-3 w-3" />}
                        </button>
                      )}
                      {editable && (
                        <button
                          type="button"
                          className="r-bullet-remove"
                          onClick={() => removeBullet(i, j)}
                          aria-label="Remove bullet"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </li>
                  );
                })}
                {editable && (
                  <li className="r-add-bullet">
                    <button type="button" onClick={() => addBullet(i)}>
                      <Plus className="h-3 w-3" /> Add bullet
                    </button>
                  </li>
                )}
              </ul>
            </div>
          ))}
        </section>
      )}

      {(resume.education.length > 0 || editable) && (
        <section>
          <h2>
            Education
            {editable && (
              <button type="button" className="r-add" onClick={addEdu} aria-label="Add education">
                <Plus className="h-3 w-3" />
              </button>
            )}
          </h2>
          {resume.education.map((ed, i) => (
            <div key={i} className="r-role-head group">
              <div className="r-role-left">
                {T(ed.degree, (v) => updateEdu(i, { degree: v }), { placeholder: "Degree" })}
                {(ed.school || editable) && (
                  <>
                    {", "}
                    {T(ed.school, (v) => updateEdu(i, { school: v }), { placeholder: "School" })}
                  </>
                )}
              </div>
              <div className="r-role-right">
                {T(ed.year ?? "", (v) => updateEdu(i, { year: v || undefined }), { placeholder: "Year" })}
                {(ed.location || editable) && (
                  <>
                    {" • "}
                    {T(ed.location ?? "", (v) => updateEdu(i, { location: v || undefined }), { placeholder: "Location" })}
                  </>
                )}
                {editable && (
                  <button type="button" className="r-remove" onClick={() => removeEdu(i)} aria-label="Remove">
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {(resume.skills.length > 0 || editable) && (
        <section>
          <h2>Skills</h2>
          <p className="r-skills">
            {T(resume.skills.join(" | "), (v) => patch({ skills: v.split(/[,|]/).map((s) => s.trim()).filter(Boolean) }), {
              placeholder: "Pipe-separated skills",
              as: "div",
              multiline: true,
            })}
          </p>
        </section>
      )}

      {resume.extras?.map((ex, i) => (
        <section key={i}>
          <h2>{ex.heading}</h2>
          <p className="r-para">
            {T(ex.items.join(" • "), (v) => {
              const items = v.split(/\s*•\s*/).filter(Boolean);
              patch({ extras: resume.extras!.map((e, idx) => (idx === i ? { ...e, items } : e)) });
            }, { as: "div", multiline: true })}
          </p>
        </section>
      ))}
    </div>
  );
});

ResumeDocument.displayName = "ResumeDocument";
export default ResumeDocument;
