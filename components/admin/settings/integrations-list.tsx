import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { formatDateTime } from '@/lib/format';
import { getAllIntegrationStates } from '@/lib/integrations/config';
import { INTEGRATION_DEFINITIONS } from '@/lib/integrations/definitions';
import { IntegrationStatus } from './integration-status';

export async function IntegrationsList() {
  const states = await getAllIntegrationStates();
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {states.map((state) => {
        const definition = INTEGRATION_DEFINITIONS[state.provider];
        const body = (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{definition.name}</span>
                <IntegrationStatus state={state} comingSoon={definition.comingSoon} />
              </div>
              <p className="mt-1 text-muted-foreground text-sm">{definition.purpose}</p>
              {state.lastTestedAt ? (
                <p
                  className={state.lastTestOk ? 'mt-1 text-[var(--success)] text-xs' : 'mt-1 text-destructive text-xs'}
                >
                  Last test {formatDateTime(state.lastTestedAt)}: {state.lastTestMessage}
                </p>
              ) : null}
            </div>
            {definition.comingSoon ? null : (
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            )}
          </>
        );
        return (
          <li key={state.provider}>
            {definition.comingSoon ? (
              <div className="flex items-center gap-4 px-5 py-4 opacity-70">{body}</div>
            ) : (
              <Link
                href={`/admin/settings/integrations/${state.provider}`}
                className="flex items-center gap-4 px-5 py-4 hover:bg-muted/50"
              >
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
