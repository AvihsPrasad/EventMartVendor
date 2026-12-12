"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CornerDownRight, LoaderCircle, Pencil, Reply, Trash2 } from "lucide-react";
import { useToast } from "@/components/toast/Toaster";
import { deleteReply, saveReply } from "@/app/(vendor)/reviews/actions";

/** The business's one public reply under a review: write, edit or remove it. */
export function ReplyBox({
  reviewId,
  reply,
  meta,
  canReply,
  businessName,
}: {
  reviewId: number;
  reply: string | null;
  meta: string | null;
  canReply: boolean;
  businessName: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(reply ?? "");
  const [pending, start] = useTransition();
  // What's on screen: updated as soon as a save/remove succeeds, then kept in sync with the server's copy.
  const [shown, setShown] = useState(reply);
  const [serverReply, setServerReply] = useState(reply);
  if (reply !== serverReply) {
    setServerReply(reply);
    setShown(reply);
  }

  const save = () =>
    start(async () => {
      const r = await saveReply({ id: reviewId, reply: text });
      if (!r.ok) return void toast({ tone: "error", title: "Reply not saved", body: r.error });
      toast({ tone: "success", title: r.message });
      setShown(text.trim());
      setEditing(false);
      router.refresh();
    });
  const remove = () => {
    if (!window.confirm("Remove your reply? Customers will no longer see it.")) return;
    start(async () => {
      const r = await deleteReply({ id: reviewId });
      if (!r.ok) return void toast({ tone: "error", title: "Not removed", body: r.error });
      toast({ tone: "success", title: r.message });
      setShown(null);
      setText("");
      router.refresh();
    });
  };

  if (editing) {
    return (
      <div className="mt-4 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-line">
        <label htmlFor={`reply-${reviewId}`} className="mb-2 block text-xs font-medium text-muted">
          Public reply from {businessName}
        </label>
        <textarea
          id={`reply-${reviewId}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          rows={3}
          autoFocus
          placeholder="Thank the customer, or explain what you’re doing about their feedback…"
          className="w-full rounded-xl border border-line bg-card-2 px-3.5 py-2.5 text-sm text-white placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-viz-line/50"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="mr-auto text-xs text-muted">Shown to everyone in the EventMart app · {text.trim().length}/1000</span>
          <button type="button" onClick={() => { setEditing(false); setText(shown ?? ""); }} disabled={pending} className="rounded-full px-4 py-2 text-sm text-muted hover:text-white">
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={pending || text.trim().length < 2}
            className="inline-flex items-center gap-2 rounded-full bg-pill px-5 py-2 text-sm font-medium text-ink hover:bg-white disabled:opacity-50"
          >
            {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : null}
            {shown ? "Save reply" : "Post reply"}
          </button>
        </div>
      </div>
    );
  }

  if (shown) {
    return (
      <div className="mt-4 flex gap-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-line">
        <CornerDownRight size={16} className="mt-0.5 shrink-0 text-brand-secondary" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-white">
            Your reply{meta ? <span className="font-normal text-muted"> · {meta}</span> : null}
          </p>
          <p className="mt-1 whitespace-pre-line text-sm text-fg">{shown}</p>
        </div>
        {canReply ? (
          <div className="flex shrink-0 items-start gap-1">
            <button type="button" onClick={() => { setText(shown); setEditing(true); }} disabled={pending} aria-label="Edit reply" title="Edit reply" className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-white">
              <Pencil size={15} aria-hidden />
            </button>
            <button type="button" onClick={remove} disabled={pending} aria-label="Remove reply" title="Remove reply" className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-rose-300">
              {pending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Trash2 size={15} aria-hidden />}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return canReply ? (
    <button type="button" onClick={() => setEditing(true)} className="mt-3 inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.04] px-4 py-1.5 text-sm text-fg hover:bg-white/10">
      <Reply size={15} aria-hidden /> Reply
    </button>
  ) : null;
}
