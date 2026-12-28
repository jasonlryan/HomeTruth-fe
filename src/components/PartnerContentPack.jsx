import { Link } from "react-router-dom";

export default function PartnerContentPack({ pack, propertyId = null, equipmentEnabled = false }) {
  if (!pack) return null;
  const sourceFor = (key) => pack.sources.find((source) => source.key === key);
  return (
    <section
      className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] bg-[var(--color-surface-default)] p-5 sm:p-6"
      aria-labelledby="content-pack-title"
    >
      <p className="text-sm font-bold text-[var(--color-accent)]">
        Synthetic preview · optional home care
      </p>
      <h2
        id="content-pack-title"
        className="mt-2 text-2xl font-bold text-[var(--color-text-default)]"
      >
        {pack.title}
      </h2>
      <p className="mt-3 text-sm leading-6 text-[var(--color-text-muted)]">
        {pack.introduction}
      </p>
      <h3 className="mt-6 font-bold">Records you may find useful</h3>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {pack.documentPrompts.map((prompt) => (
          <li
            key={prompt.key}
            className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4"
          >
            <h4 className="font-bold">{prompt.title}</h4>
            <p className="mt-2 text-sm leading-6 text-[var(--color-text-muted)]">
              {prompt.explanation}
            </p>
            {sourceFor(prompt.source)?.url && (
              <a
                className="mt-2 inline-block text-sm underline"
                href={sourceFor(prompt.source).url}
                target="_blank"
                rel="noreferrer"
              >
                {sourceFor(prompt.source).label}
              </a>
            )}
            {!sourceFor(prompt.source)?.url && (
              <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                HomeTruth suggestion · product approval pending
              </p>
            )}
          </li>
        ))}
      </ul>
      <h3 className="mt-6 font-bold">Practical next steps</h3>
      <ul className="mt-3 grid gap-4">
        {pack.actionPrompts.map((prompt) => (
          <li key={prompt.key}>
            <h4 className="font-bold">{prompt.title}</h4>
            <p className="mt-1 text-sm leading-6 text-[var(--color-text-muted)]">
              {prompt.explanation}
            </p>
            <p className="mt-1 text-sm leading-6 text-[var(--color-text-muted)]">
              {prompt.interpretation}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-6 border-t border-[var(--color-border-default)] pt-4 text-sm leading-6 text-[var(--color-text-muted)]">
        {pack.boundary}
      </p>
      {propertyId ? (
        <>
          <Link
            className="mt-4 inline-block font-bold underline"
            to={`/property-profile?propertyId=${encodeURIComponent(propertyId)}`}
          >
            Open your home records and actions
          </Link>
          {equipmentEnabled && (
            <Link
              className="mt-4 block font-bold underline"
              to={`/appliances?home=${encodeURIComponent(propertyId)}`}
            >
              Open your devices and equipment
            </Link>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-[var(--color-text-muted)]">
          Complete the account, permission and home setup steps below to use
          your own records.
        </p>
      )}
    </section>
  );
}
