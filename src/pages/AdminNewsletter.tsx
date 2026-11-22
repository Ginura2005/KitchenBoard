import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useRecipes } from "../context/RecipeContext";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toast";
import {
  createNewsletter,
  deleteNewsletter,
  fetchAdminNewsletters,
  sendNewsletter,
  updateNewsletter,
  type Newsletter,
} from "../api/client";

export function AdminNewsletter() {
  const { currentUser, isLoggedIn, loading } = useRecipes();
  const { pushToast } = useToast();
  const [items, setItems] = useState<Newsletter[]>([]);
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<"draft" | "scheduled">("draft");

  const load = useCallback(async () => {
    const data = await fetchAdminNewsletters();
    setItems(data.newsletters);
    setSubscriberCount(data.subscriberCount);
    setEmailConfigured(data.emailConfigured);
  }, []);

  useEffect(() => {
    if (!isLoggedIn || currentUser?.role !== "admin") return;
    void load().catch((err) =>
      pushToast(
        err instanceof Error ? err.message : "Failed to load",
        "error",
      ),
    );
  }, [isLoggedIn, currentUser?.role, load, pushToast]);

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        Loading…
      </main>
    );
  }

  if (!isLoggedIn || currentUser?.role !== "admin") {
    return <Navigate to="/profile" replace />;
  }

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setSubject("");
    setBody("");
    setStatus("draft");
  };

  const onEdit = (n: Newsletter) => {
    setEditingId(n.id);
    setTitle(n.title);
    setSubject(n.subject);
    setBody(n.body);
    setStatus(n.status === "scheduled" ? "scheduled" : "draft");
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editingId) {
        await updateNewsletter({
          id: editingId,
          title,
          subject,
          body,
          status,
        });
        pushToast("Newsletter updated", "success");
      } else {
        await createNewsletter({ title, subject, body, status });
        pushToast("Newsletter created", "success");
      }
      resetForm();
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const onSend = async (id: string) => {
    if (
      !window.confirm(
        `Send this newsletter to about ${subscriberCount} subscribers now?`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const { result } = await sendNewsletter(id);
      if (result.skipped) {
        pushToast(
          "Email not configured — accept Resend on Vercel first",
          "error",
        );
      } else {
        pushToast(
          `Sent to ${result.sent} (failed ${result.failed})`,
          "success",
        );
      }
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Send failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this newsletter?")) return;
    setBusy(true);
    try {
      await deleteNewsletter(id);
      pushToast("Deleted", "success");
      if (editingId === id) resetForm();
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 md:px-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-wide text-accent-green-dark uppercase">
            Admin
          </p>
          <h1 className="font-hand text-4xl font-semibold text-on-surface">
            Monthly newsletter
          </h1>
          <p className="mt-2 max-w-xl text-sm text-on-surface-variant">
            Draft issues, schedule them, or send now. A cron also runs on the
            1st of each month (14:00 UTC) and will send a scheduled issue or an
            auto digest of top fridge recipes.
          </p>
        </div>
        <div className="rounded-xl border border-outline-variant/40 bg-white px-4 py-3 text-sm shadow-sm">
          <p>
            <span className="font-bold text-on-surface">{subscriberCount}</span>{" "}
            subscribers
          </p>
          <p
            className={
              emailConfigured
                ? "text-accent-green-dark"
                : "font-semibold text-amber-800"
            }
          >
            {emailConfigured ? "Resend connected" : "Resend not configured"}
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => void onSubmit(e)}
        className="mb-10 space-y-4 rounded-xl border border-outline-variant/40 bg-paper p-6 shadow-sm"
      >
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Icon name="edit_note" className="text-primary" />
          {editingId ? "Edit issue" : "New issue"}
        </h2>
        <label className="block text-sm font-semibold">
          Title
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-lg border border-outline-variant/50 bg-white px-3 py-2 font-normal"
            maxLength={120}
          />
        </label>
        <label className="block text-sm font-semibold">
          Email subject
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="mt-1 w-full rounded-lg border border-outline-variant/50 bg-white px-3 py-2 font-normal"
            maxLength={180}
          />
        </label>
        <label className="block text-sm font-semibold">
          Body (plain text; blank lines become paragraphs)
          <textarea
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={10}
            className="mt-1 w-full rounded-lg border border-outline-variant/50 bg-white px-3 py-2 font-normal"
            maxLength={20000}
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <select
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as "draft" | "scheduled")
            }
            className="rounded-lg border border-outline-variant/50 bg-white px-3 py-2 font-normal"
          >
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled (for monthly cron)</option>
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-accent-green px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
          >
            {editingId ? "Save changes" : "Create"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-outline-variant/60 px-4 py-2 text-sm font-semibold"
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Issues</h2>
        {items.length === 0 ? (
          <p className="text-on-surface-variant">No newsletters yet.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((n) => (
              <li
                key={n.id}
                className="rounded-xl border border-outline-variant/40 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-on-surface">{n.title}</p>
                    <p className="text-sm text-on-surface-variant">
                      {n.subject}
                    </p>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {n.status}
                      {n.sentAt
                        ? ` · sent ${new Date(n.sentAt).toLocaleString()} · ${n.recipientCount ?? 0} recipients`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {n.status !== "sent" && n.status !== "sending" && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onEdit(n)}
                          className="rounded-lg border border-outline-variant/60 px-3 py-1.5 text-xs font-bold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onSend(n.id)}
                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Send now
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onDelete(n.id)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-8 text-sm text-on-surface-variant">
        <Link to="/profile" className="font-semibold underline">
          Back to profile
        </Link>
      </p>
    </main>
  );
}
