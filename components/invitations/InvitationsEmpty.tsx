import { ButtonLink } from "@/components/Button";
import { MailIcon } from "@/components/icons";

/** No events or no guests yet: invitations need both. */
export function InvitationsEmpty() {
  return (
    <div className="mx-auto mt-8 w-full max-w-[460px] space-y-5 rounded-card border border-border bg-surface p-8 text-center shadow-card sm:p-10">
      <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-lilac text-plum">
        <MailIcon className="text-3xl" />
      </div>
      <div className="space-y-1.5">
        <h2 className="font-display text-2xl text-ink">Add events and guests first</h2>
        <p className="text-xs text-ink-secondary">
          Invitations are sent for the events each guest is invited to.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <ButtonLink href="/events" variant="secondary">
          Add an event
        </ButtonLink>
        <ButtonLink href="/guests">Add guests</ButtonLink>
      </div>
    </div>
  );
}
