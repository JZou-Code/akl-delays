import type { ReactElement } from 'react';
import { LoadNotice, SearchBox } from '../../components/index.ts';
import { ConnectionList } from './ConnectionList.tsx';
import { useConnections } from './useConnections.ts';

export interface ChangeSectionProps {
  stopId: string;
  from: string;
  to: string;
  onFrom: (text: string) => void;
  onTo: (text: string) => void;
}

function Results({ stopId, from, to }: { stopId: string; from: string; to: string }): ReactElement {
  const { data, error, loading } = useConnections(stopId, from, to);
  if (data === undefined) return <LoadNotice loading={loading} error={error} />;
  return (
    <>
      {error !== undefined && <LoadNotice loading={false} error={error} />}
      <ConnectionList connections={data.connections} from={from} to={to} />
    </>
  );
}

// Asks which route the rider arrives on and which they change to, then says whether each change can be made.
export function ChangeSection({
  stopId,
  from,
  to,
  onFrom,
  onTo,
}: ChangeSectionProps): ReactElement {
  return (
    <section className="change" aria-labelledby="change-heading">
      <h3 id="change-heading">Changing here?</h3>
      <p className="stop-note">
        Name the route you arrive on and the route you change to. Each arrival is matched with the
        first service you can catch, from this stop or one within 200 metres.
      </p>
      <form
        className="filters"
        aria-label="Routes to change between"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <SearchBox label="Arriving on" name="from" value={from} onChange={onFrom} />
        <SearchBox label="Changing to" name="to" value={to} onChange={onTo} />
      </form>
      {from !== '' && to !== '' && <Results stopId={stopId} from={from} to={to} />}
    </section>
  );
}
