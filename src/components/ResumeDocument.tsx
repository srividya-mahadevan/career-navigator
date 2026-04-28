import { forwardRef } from "react";
import type { TailoredResume } from "@/lib/types";

interface Props {
  resume: TailoredResume;
}

const ResumeDocument = forwardRef<HTMLDivElement, Props>(({ resume }, ref) => {
  const h = resume.header;
  const contactItems = [h.location, h.email, h.phone, h.linkedin, h.website].filter(Boolean) as string[];

  return (
    <div ref={ref} className="resume-print">
      <header className="r-header">
        <h1>{h.name}</h1>
        {h.title && <div className="r-title">{h.title}</div>}
        {contactItems.length > 0 && (
          <div className="r-contact">
            {contactItems.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </div>
        )}
      </header>

      {resume.summary && (
        <section>
          <h2>Summary</h2>
          <p className="r-para">{resume.summary}</p>
        </section>
      )}

      {resume.experience.length > 0 && (
        <section>
          <h2>Experience</h2>
          {resume.experience.map((role, i) => (
            <div key={i} className="r-role">
              <div className="r-role-head">
                <div className="r-role-left">
                  <strong>{role.title}</strong>
                  {role.company && <>, {role.company}</>}
                </div>
                <div className="r-role-right">
                  {role.start} – {role.end}
                  {role.location && <> • {role.location}</>}
                </div>
              </div>
              {role.bullets.length > 0 && (
                <ul>
                  {role.bullets.map((b, j) => (
                    <li key={j}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {resume.education.length > 0 && (
        <section>
          <h2>Education</h2>
          {resume.education.map((ed, i) => (
            <div key={i} className="r-role-head">
              <div className="r-role-left">
                <strong>{ed.degree}</strong>
                {ed.school && <>, {ed.school}</>}
              </div>
              <div className="r-role-right">
                {ed.year}
                {ed.location && <> • {ed.location}</>}
              </div>
            </div>
          ))}
        </section>
      )}

      {resume.skills.length > 0 && (
        <section>
          <h2>Skills</h2>
          <p className="r-skills">{resume.skills.join(", ")}</p>
        </section>
      )}

      {resume.extras?.map((ex, i) => (
        <section key={i}>
          <h2>{ex.heading}</h2>
          <p className="r-para">{ex.items.join(" • ")}</p>
        </section>
      ))}
    </div>
  );
});

ResumeDocument.displayName = "ResumeDocument";
export default ResumeDocument;
