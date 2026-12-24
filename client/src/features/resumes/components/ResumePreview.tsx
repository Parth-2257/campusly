import {
  DEFAULT_SECTION_ORDER,
  SECTION_LABELS,
  type ResumeDraft,
  type ResumeSectionKey,
} from '../api';

interface ResumePreviewProps {
  resume: Partial<ResumeDraft>;
  id?: string;
}

function SectionHeading({
  template,
  children,
}: {
  template: ResumeDraft['template'];
  children: string;
}) {
  if (template === 'CLASSIC') {
    return (
      <h2 className="mb-2 border-b border-slate-900 pb-0.5 font-serif text-xs font-bold uppercase tracking-widest text-slate-900">
        {children}
      </h2>
    );
  }
  if (template === 'MINIMAL') {
    return (
      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">
        {children}
      </h2>
    );
  }
  return (
    <h2 className="mb-2 border-l-3 border-indigo-600 pl-2 text-xs font-bold uppercase tracking-wider text-indigo-800">
      {children}
    </h2>
  );
}

export default function ResumePreview({ resume, id }: ResumePreviewProps) {
  const template: ResumeDraft['template'] = resume.template ?? 'MODERN';
  const info = resume.personalInfo ?? {
    fullName: '',
    headline: '',
    email: '',
    phone: '',
    location: '',
    department: '',
    rollNumber: '',
  };
  const order: ResumeSectionKey[] =
    resume.sectionOrder && resume.sectionOrder.length > 0
      ? resume.sectionOrder
      : DEFAULT_SECTION_ORDER;

  const contactBits = [info.email, info.phone, info.location, info.department].filter(
    (v) => v && v.trim(),
  );

  function renderSection(key: ResumeSectionKey) {
    switch (key) {
      case 'summary':
        if (!resume.summary?.trim()) return null;
        return (
          <section key="summary" className="mb-4">
            <SectionHeading template={template}>{SECTION_LABELS.summary}</SectionHeading>
            <p className="whitespace-pre-line text-[12px] leading-relaxed text-slate-700">
              {resume.summary}
            </p>
          </section>
        );

      case 'education': {
        const items = (resume.education ?? []).filter(
          (e) => e.institution.trim() || e.degree.trim(),
        );
        if (items.length === 0) return null;
        return (
          <section key="education" className="mb-4">
            <SectionHeading template={template}>{SECTION_LABELS.education}</SectionHeading>
            <div className="space-y-2.5">
              {items.map((edu) => (
                <div key={edu.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[12.5px] font-semibold text-slate-900">
                      {edu.institution || 'Institution'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {[edu.startYear, edu.endYear].filter(Boolean).join(' – ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px] text-slate-700">
                    <p>{[edu.degree, edu.field].filter(Boolean).join(' in ')}</p>
                    {edu.score && <p className="font-medium text-slate-800">{edu.score}</p>}
                  </div>
                  {edu.highlights && (
                    <p className="mt-0.5 text-[11px] text-slate-600">{edu.highlights}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'experience': {
        const items = (resume.experience ?? []).filter((e) => e.company.trim() || e.role.trim());
        if (items.length === 0) return null;
        return (
          <section key="experience" className="mb-4">
            <SectionHeading template={template}>{SECTION_LABELS.experience}</SectionHeading>
            <div className="space-y-3">
              {items.map((exp) => (
                <div key={exp.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[12.5px] font-semibold text-slate-900">
                      {exp.role || 'Role'}
                      {exp.company && (
                        <span className="font-normal text-slate-700"> — {exp.company}</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {[exp.startDate, exp.current ? 'Present' : exp.endDate]
                        .filter(Boolean)
                        .join(' – ')}
                    </p>
                  </div>
                  {exp.location && <p className="text-[11px] text-slate-500">{exp.location}</p>}
                  {exp.bullets.filter((b) => b.trim()).length > 0 && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.5px] leading-snug text-slate-700">
                      {exp.bullets
                        .filter((b) => b.trim())
                        .map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'projects': {
        const items = (resume.projects ?? []).filter((p) => p.name.trim());
        if (items.length === 0) return null;
        return (
          <section key="projects" className="mb-4">
            <SectionHeading template={template}>{SECTION_LABELS.projects}</SectionHeading>
            <div className="space-y-2.5">
              {items.map((proj) => (
                <div key={proj.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[12.5px] font-semibold text-slate-900">
                      {proj.name}
                      {proj.techStack && (
                        <span className="font-normal text-slate-600"> | {proj.techStack}</span>
                      )}
                    </p>
                    {proj.date && <p className="text-[11px] text-slate-600">{proj.date}</p>}
                  </div>
                  {proj.url && (
                    <p className="text-[10.5px] text-indigo-700 underline">{proj.url}</p>
                  )}
                  {proj.bullets.filter((b) => b.trim()).length > 0 && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.5px] leading-snug text-slate-700">
                      {proj.bullets
                        .filter((b) => b.trim())
                        .map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'skills': {
        const groups = (resume.skills ?? []).filter(
          (g) => g.items.filter((i) => i.trim()).length > 0,
        );
        if (groups.length === 0) return null;
        return (
          <section key="skills" className="mb-4">
            <SectionHeading template={template}>{SECTION_LABELS.skills}</SectionHeading>
            <div className="space-y-1">
              {groups.map((group) => (
                <p key={group.id} className="text-[11.5px] leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">
                    {group.category || 'Skills'}:{' '}
                  </span>
                  {group.items.filter((i) => i.trim()).join(', ')}
                </p>
              ))}
            </div>
          </section>
        );
      }

      case 'certifications': {
        const items = (resume.certifications ?? []).filter((c) => c.name.trim());
        if (items.length === 0) return null;
        return (
          <section key="certifications" className="mb-4">
            <SectionHeading template={template}>{SECTION_LABELS.certifications}</SectionHeading>
            <ul className="space-y-1 text-[11.5px] text-slate-700">
              {items.map((cert) => (
                <li key={cert.id} className="flex flex-wrap justify-between gap-2">
                  <span>
                    <span className="font-semibold text-slate-900">{cert.name}</span>
                    {cert.issuer && ` — ${cert.issuer}`}
                  </span>
                  {cert.date && <span className="text-[11px] text-slate-600">{cert.date}</span>}
                </li>
              ))}
            </ul>
          </section>
        );
      }

      case 'achievements': {
        const items = (resume.achievements ?? []).filter((a) => a.title.trim());
        if (items.length === 0) return null;
        return (
          <section key="achievements" className="mb-4">
            <SectionHeading template={template}>{SECTION_LABELS.achievements}</SectionHeading>
            <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-slate-700">
              {items.map((ach) => (
                <li key={ach.id}>
                  <span className="font-semibold text-slate-900">{ach.title}</span>
                  {ach.description && ` — ${ach.description}`}
                  {ach.date && <span className="text-[10.5px] text-slate-500"> ({ach.date})</span>}
                </li>
              ))}
            </ul>
          </section>
        );
      }

      case 'links': {
        const items = (resume.links ?? []).filter((l) => l.url.trim());
        if (items.length === 0) return null;
        return (
          <section key="links" className="mb-2">
            <SectionHeading template={template}>{SECTION_LABELS.links}</SectionHeading>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              {items.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-700 underline"
                >
                  {link.label || link.url}
                </a>
              ))}
            </div>
          </section>
        );
      }
      default:
        return null;
    }
  }

  const fontClass = template === 'CLASSIC' ? 'font-serif' : 'font-sans';

  return (
    <div
      id={id}
      className={`mx-auto w-full rounded-xl border border-slate-200 bg-white p-7 text-slate-900 shadow-sm print:m-0 print:rounded-none print:border-0 print:p-6 print:shadow-none ${fontClass}`}
    >
      {/* Header */}
      <header
        className={`mb-5 ${
          template === 'CLASSIC'
            ? 'border-b-2 border-slate-900 pb-3 text-center'
            : template === 'MINIMAL'
              ? 'border-b border-slate-200 pb-3 text-left'
              : 'border-b-2 border-indigo-600 pb-3 text-left'
        }`}
      >
        <h1
          className={`font-bold tracking-tight ${
            template === 'CLASSIC'
              ? 'text-2xl text-slate-900'
              : template === 'MINIMAL'
                ? 'text-2xl font-semibold text-slate-900'
                : 'text-2xl text-indigo-950'
          }`}
        >
          {info.fullName || 'Your Name'}
        </h1>
        {info.headline && (
          <p
            className={`mt-0.5 text-sm ${
              template === 'MODERN' ? 'font-medium text-indigo-700' : 'text-slate-600'
            }`}
          >
            {info.headline}
          </p>
        )}
        {contactBits.length > 0 && (
          <p
            className={`mt-1.5 text-[11px] text-slate-600 ${
              template === 'CLASSIC' ? 'justify-center' : ''
            }`}
          >
            {contactBits.join('  •  ')}
          </p>
        )}
      </header>

      {/* Ordered sections */}
      <div>{order.map((key) => renderSection(key))}</div>
    </div>
  );
}
