type Status = "pending" | "approved" | "changes_requested";

const styles: Record<Status, string> = {
  pending: "bg-zinc-200 text-zinc-700",
  approved: "bg-emerald-100 text-emerald-800",
  changes_requested: "bg-amber-100 text-amber-800",
};

function wording(
  status: Status,
  viewer: "staff" | "client",
  clientName: string
) {
  if (viewer === "client") {
    if (status === "pending") return "Waiting for your review";
    if (status === "approved") return "Approved";
    return "Changes requested";
  }

  if (status === "pending") return `Waiting for ${clientName}`;
  if (status === "approved") return `Approved by ${clientName}`;
  return `${clientName} requested changes`;
}

export function DeliverableStatus({
  status,
  viewer,
  clientName = "the client",
  decidedOn,
}: {
  status: Status;
  viewer: "staff" | "client";
  clientName?: string;
  decidedOn?: string; // a date like 2026-12-05
}) {
  return (
    <span
      className={`inline-block self-start rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {wording(status, viewer, clientName)}
      {decidedOn ? ` · ${decidedOn}` : ""}
    </span>
  );
}