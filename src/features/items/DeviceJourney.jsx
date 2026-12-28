const validDocumentId = (value) => /^[1-9]\d*$/.test(String(value || ''));
const date = (value) => {
  if (typeof value !== 'string' || !value || !Number.isFinite(new Date(value).getTime()))
    return 'Date not supplied';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
    ...(value.includes('T') ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(new Date(value));
};
export default function DeviceJourney({ journey, onOpenSource }) {
  if (journey?.version !== 'device-journey-v1' || journey.synthetic !== true) return null;
  const events = Array.isArray(journey.events) ? journey.events : [];
  const readable =
    events.length > 0 && events.every((event) => event.source?.state === 'available');
  const status = {
    monitoring: 'Monitoring recorded',
    resolved: 'Recorded journey closed',
    requires_attention: 'Follow-up needed',
  }[journey.status];
  return (
    <section
      className="journey-panel item-intake device-journey"
      aria-label="Device installation, alert and repair"
    >
      <p className="journey-note">Synthetic demonstration · Your private device record</p>
      <h2>{journey.deviceLabel || 'Device journey'}</h2>
      <p>
        {journey.boundary ||
          'No live hardware connection or automatic valve control is demonstrated.'}
      </p>
      {readable && status ? (
        <p className="device-journey-status">{status}</p>
      ) : (
        <p>
          Some supporting records are unavailable; the outcome cannot be confirmed from this view.
        </p>
      )}
      <ol className="device-journey-events">
        {events.map((event, index) => (
          <li key={event.id || index}>
            {event.source?.state === 'available' ? (
              <>
                <h3>{event.title}</h3>
                <p className="journey-note">
                  {date(event.occurredAt)}
                  {typeof event.occurredAt === 'string' && event.occurredAt.includes('T')
                    ? ' UTC'
                    : ''}
                </p>
                <p>{event.summary}</p>
                <p className="journey-note">
                  Source: {event.source.label || 'Saved supporting record'}
                </p>
                {validDocumentId(event.source.documentId) && onOpenSource && (
                  <button
                    type="button"
                    className="journey-link"
                    onClick={() => onOpenSource(event.source.documentId)}
                  >
                    Open source for {event.title}
                  </button>
                )}
              </>
            ) : (
              <>
                <h3>Supporting record unavailable</h3>
                <p>
                  The date, event details and source link are withheld. Refresh this item after
                  access to the record has been checked.
                </p>
              </>
            )}
          </li>
        ))}
      </ol>
      {!events.length && <p>No sourced device journey events are available.</p>}
      <p className="journey-note">
        A suspected-leak alert is not a diagnosis. These source-backed synthetic records are not
        live telemetry or a guarantee of the device’s current condition.
      </p>
    </section>
  );
}
