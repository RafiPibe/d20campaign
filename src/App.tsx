import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useMutation,
  useQuery,
} from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import type { FunctionReturnType } from "convex/server";
import { DEFAULT_MIN_PASSWORD_LENGTH } from "@convex-dev/auth/methods/username-password";
import {
  type SignInWithUsernamePasswordResult,
  type SignUpWithUsernamePasswordResult,
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { Component, useEffect, useState, type ReactNode } from "react";
import {
  BookOpen,
  Calculator,
  ChevronRight,
  Crown,
  FileDown,
  KeyRound,
  LogOut,
  PanelRightClose,
  Pencil,
  Sword,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Table } from "./Table";
import { Catalog } from "./CatalogPanel";
import { SpellSearch } from "./SpellSearch";
import { HomeDice } from "./HomeDice";
import { PointBuy } from "./PointBuy";
import { Button, Field, Logo } from "./ui";
import { errorText } from "./errors";
import { useSettings } from "./settings";

// Route lives in the hash: "#/c/<campaignId>" opens a table, anything else is the lobby.
function useCampaignRoute() {
  const read = () =>
    (location.hash.match(/^#\/c\/(\w+)$/)?.[1] ??
      null) as Id<"campaigns"> | null;
  const [id, setId] = useState(read);
  useEffect(() => {
    const on = () => setId(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return [
    id,
    (next: Id<"campaigns"> | null) =>
      (location.hash = next ? `/c/${next}` : ""),
  ] as const;
}

export default function App() {
  const [campaignId, open] = useCampaignRoute();
  const { lowFx, theme, hudScale, reduceMotion, highContrast, gridStrength } =
    useSettings();
  useEffect(
    () => void document.documentElement.classList.toggle("calm", reduceMotion),
    [reduceMotion],
  );
  useEffect(
    () =>
      void document.documentElement.classList.toggle("contrast", highContrast),
    [highContrast],
  );
  useEffect(
    () =>
      document.documentElement.style.setProperty(
        "--grid-alpha",
        String(gridStrength),
      ),
    [gridStrength],
  );
  useEffect(
    () => document.documentElement.style.setProperty("--hud", String(hudScale)),
    [hudScale],
  );
  useEffect(
    () => void document.documentElement.classList.toggle("lowfx", lowFx),
    [lowFx],
  );
  useEffect(
    () => void (document.documentElement.dataset.theme = theme),
    [theme],
  );
  return (
    <>
      <AuthLoading>
        <div className="grid h-dvh place-items-center text-fg3">Loading</div>
      </AuthLoading>
      <Unauthenticated>
        <SignIn />
      </Unauthenticated>
      <Authenticated>
        <NameGate>
          {campaignId ? (
            <TableGuard key={campaignId} onLeave={() => open(null)}>
              <Table campaignId={campaignId} onLeave={() => open(null)} />
            </TableGuard>
          ) : (
            <Lobby onOpen={open} />
          )}
        </NameGate>
      </Authenticated>
    </>
  );
}

// Username typed on the sign-up form, saved once the new account is signed in.
let pendingName: string | null = null;

// Saves the sign-up username; accounts without one (older ones) pick it here.
function NameGate({ children }: { children: React.ReactNode }) {
  const me = useQuery(api.users.me);
  const setName = useMutation(api.users.setName);
  const [name, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(pendingName !== null);
  useEffect(() => {
    if (pendingName === null || !me?.needsName) return;
    const n = pendingName;
    pendingName = null;
    setName({ name: n })
      .catch((err) => {
        setValue(n);
        setError(errorText(err));
      })
      .finally(() => setSaving(false));
  }, [me, setName]);
  if (me === undefined || (saving && me.needsName))
    return (
      <div className="grid h-dvh place-items-center text-fg3">Loading</div>
    );
  if (!me.needsName) return children;
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <form
        className="flex w-full max-w-90 flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          setName({ name }).catch((err) => setError(errorText(err)));
        }}
      >
        <Logo />
        <h1 className="mt-10 mb-2 font-serif text-[40px] leading-[1.08] tracking-[-0.01em]">
          What should the table call you
        </h1>
        <Field label="Username, shown to other players">
          <input
            value={name}
            onChange={(e) => setValue(e.target.value)}
            placeholder="e.g. John DnD"
            maxLength={24}
            autoFocus
            required
          />
        </Field>
        {error && <p className="text-[13px] text-neg">{error}</p>}
        <Button type="submit" variant="primary" size="lg" className="mt-2">
          Continue
        </Button>
      </form>
    </main>
  );
}

function SignIn() {
  const { signIn, pending: a } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: b } = useSignUpWithUsernamePassword(api.auth);
  const pending = a || b;
  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const signingUp = flow === "signUp";

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="w-full max-w-90">
        <Logo />
        <h1 className="mt-10 font-serif text-[40px] leading-[1.08] tracking-[-0.01em]">
          {signingUp ? "Pull up a chair" : "Your table is ready"}
        </h1>
        <p className="mt-3 text-[15px] leading-[22px] text-fg2">
          Run campaigns with a shared map, live tokens and dice everyone can
          trust
        </p>
        <form
          className="mt-8 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            // The email is the login; trim and lowercase so "Pibe@Gmail.com " finds the same account.
            const login = email.trim().toLowerCase();
            if (signingUp) {
              const name = username.trim();
              // Same rules as users.setName, checked before the account exists.
              if (name.length < 2 || name.length > 24)
                return setError("Username needs 2 to 24 characters");
              if (name.includes("@"))
                return setError(
                  "Pick a name, not an email. Other players see your username",
                );
              if (password !== confirm)
                return setError("Passwords don't match");
              pendingName = name;
            }
            void (signingUp ? signUp : signIn)({
              username: login,
              password,
            }).then((r) => {
              if (r.status !== "complete") {
                pendingName = null;
                setError(authError(r.userError));
              }
            });
          }}
        >
          <Field label="Email">
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={pending}
            />
          </Field>
          {signingUp && (
            <Field label="Username, shown to other players">
              <input
                autoComplete="nickname"
                placeholder="e.g. John DnD"
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={pending}
              />
            </Field>
          )}
          <Field label="Password">
            <input
              type="password"
              autoComplete={signingUp ? "new-password" : "current-password"}
              minLength={signingUp ? DEFAULT_MIN_PASSWORD_LENGTH : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={pending}
            />
          </Field>
          {signingUp && (
            <Field label="Confirm password">
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                disabled={pending}
              />
            </Field>
          )}
          {error && (
            <p className="text-[13px] text-neg" role="alert">
              {error}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={pending}
            className="mt-2"
          >
            {signingUp ? "Create account" : "Sign in"}
          </Button>
        </form>
        <p className="mt-6 text-[13px] text-fg3">
          {signingUp ? "Have an account?" : "New here?"}{" "}
          <button
            className="text-fg2 underline underline-offset-4 transition-colors hover:text-fg"
            onClick={() => {
              setFlow(signingUp ? "signIn" : "signUp");
              setError(null);
            }}
          >
            {signingUp ? "Sign in" : "Create an account"}
          </button>
        </p>
      </div>
    </main>
  );
}

type UserError = Extract<
  SignInWithUsernamePasswordResult | SignUpWithUsernamePasswordResult,
  { status: "error" }
>["userError"];

function authError(e: UserError): string {
  switch (e.error) {
    case "USER_NOT_FOUND":
    case "INVALID_CREDENTIALS":
      return "Wrong email or password";
    case "RATE_LIMITED":
      return `Too many attempts, try again in ${Math.ceil(e.retryAfterMs / 1000)}s`;
    case "USERNAME_TAKEN":
      return "An account with that email already exists";
    case "USERNAME_TOO_SHORT":
      return "Enter your email";
    case "USERNAME_TOO_LONG":
      return `Email can be at most ${e.maximumLength} characters`;
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Email can't start or end with a space";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "That email has characters that aren't allowed";
    case "PASSWORD_TOO_SHORT":
      return `Password needs at least ${e.minimumLength} characters`;
    case "PASSWORD_TOO_LONG":
      return `Password can be at most ${e.maximumLength} characters`;
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "Password can't start or end with a space";
    case "PASSWORD_TOO_COMMON":
      return "That password is too common";
    case "OTHER_ERROR":
      console.error(e.cause);
      return "Something went wrong, try again";
    default:
      e satisfies never;
      return "Something went wrong, try again";
  }
}

type PasswordChangeError = Extract<
  FunctionReturnType<typeof api.auth.changePassword>,
  { success: false }
>["userError"];

function passwordChangeError(e: PasswordChangeError): string {
  switch (e.error) {
    case "NOT_LOGGED_IN":
      return "Sign in again to change your password";
    case "INVALID_CREDENTIALS":
      return "Current password is incorrect";
    case "RATE_LIMITED":
      return `Too many attempts, try again in ${Math.ceil(e.retryAfterMs / 1000)}s`;
    case "PASSWORD_TOO_SHORT":
      return `New password needs at least ${e.minimumLength} characters`;
    case "PASSWORD_TOO_LONG":
      return `New password can be at most ${e.maximumLength} characters`;
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "New password can't start or end with a space";
    case "PASSWORD_TOO_COMMON":
      return "That password is too common";
    default:
      e satisfies never;
      return "Something went wrong, try again";
  }
}

function Lobby({ onOpen }: { onOpen: (id: Id<"campaigns">) => void }) {
  const me = useQuery(api.users.me);
  const campaigns = useQuery(api.campaigns.mine);
  const create = useMutation(api.campaigns.create);
  const join = useMutation(api.campaigns.join);
  const rename = useMutation(api.campaigns.rename);
  const remove = useMutation(api.campaigns.remove);
  const changePassword = useMutation(api.auth.changePassword);
  const { signOut } = useAuthActions();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    id: Id<"campaigns">;
    name: string;
    draft: string;
    busy: boolean;
    error: string | null;
  } | null>(null);
  const [deleting, setDeleting] = useState<{
    id: Id<"campaigns">;
    name: string;
    typed: string;
    busy: boolean;
    error: string | null;
  } | null>(null);
  const [changingPassword, setChangingPassword] = useState<{
    current: string;
    next: string;
    confirm: string;
    signOutOthers: boolean;
    busy: boolean;
    error: string | null;
    done: boolean;
  } | null>(null);
  const [browse, setBrowse] = useState<"spells" | "items" | "pointbuy" | null>(
    null,
  );
  const [homeDice, setHomeDice] = useState(false); // dice panel starts closed every visit

  const run = (p: Promise<Id<"campaigns">>) => {
    setError(null);
    p.then(onOpen, (e) => setError(errorText(e)));
  };

  return (
    // The dice panel slides in from the right; on wide screens the page makes room for it.
    <div
      className={`transition-[padding] duration-300 motion-reduce:transition-none ${homeDice ? "xl:pr-[26rem]" : ""}`}
    >
      <main className="mx-auto w-full max-w-180 px-4 pt-6 pb-16 sm:px-8">
        <header className="flex h-12 items-center justify-between">
          <Logo />
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() =>
                setChangingPassword({
                  current: "",
                  next: "",
                  confirm: "",
                  signOutOthers: true,
                  busy: false,
                  error: null,
                  done: false,
                })
              }
            >
              <KeyRound size={16} strokeWidth={1.5} />
              Password
            </Button>
            <Button onClick={() => void signOut()}>
              <LogOut size={16} strokeWidth={1.5} />
              Sign out
            </Button>
          </div>
        </header>

        <div className="mt-16 flex flex-wrap items-baseline gap-3">
          <h1 className="text-[32px] leading-[1.15] font-medium">Campaigns</h1>
          {me?.isAdmin && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-[12px] font-medium text-accent">
              <Crown size={13} strokeWidth={1.75} />
              Master of Masters
            </span>
          )}
        </div>
        {me?.isAdmin && (
          <p className="mt-1.5 text-[13px] text-fg3">
            All campaigns · full DM access
          </p>
        )}

        <section className="mt-8 overflow-hidden rounded-[14px] border border-line bg-card">
          {campaigns === undefined ? (
            <p className="px-5 py-4 text-fg3">Loading</p>
          ) : campaigns.length === 0 ? (
            <p className="px-5 py-4 text-fg2">
              No campaigns yet. Start one below or join with a code from your
              DM.
            </p>
          ) : (
            campaigns.map((c) => (
              <div
                key={c._id}
                className="flex min-h-14 items-center gap-2 border-b border-line transition-colors last:border-b-0 hover:bg-raised"
              >
                <button
                  onClick={() => onOpen(c._id)}
                  className={`flex min-w-0 flex-1 items-center gap-3 py-3 pl-5 text-left ${c.role === "dm" ? "pr-2" : "pr-5"}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">
                      {c.name}
                    </span>
                    {me?.isAdmin && c.dmName && (
                      <span className="block truncate text-[12px] text-fg3">
                        DM: {c.dmName} · {c.memberCount}{" "}
                        {c.memberCount === 1 ? "member" : "members"}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[13px] text-fg3">
                    {me?.isAdmin
                      ? "Master of Masters"
                      : c.role === "dm"
                        ? "Dungeon Master"
                        : "Player"}
                  </span>
                  <ChevronRight
                    size={16}
                    strokeWidth={1.5}
                    className="shrink-0 text-fg3"
                  />
                </button>
                {c.role === "dm" && (
                  <div className="flex shrink-0 items-center gap-0.5 pr-3">
                    <button
                      type="button"
                      aria-label={`Rename ${c.name}`}
                      title="Rename campaign"
                      onClick={() =>
                        setEditing({
                          id: c._id,
                          name: c.name,
                          draft: c.name,
                          busy: false,
                          error: null,
                        })
                      }
                      className="grid size-8 place-items-center rounded-[8px] text-fg3 transition-colors hover:bg-card hover:text-fg"
                    >
                      <Pencil size={15} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${c.name}`}
                      title="Delete campaign"
                      onClick={() =>
                        setDeleting({
                          id: c._id,
                          name: c.name,
                          typed: "",
                          busy: false,
                          error: null,
                        })
                      }
                      className="grid size-8 place-items-center rounded-[8px] text-fg3 transition-colors hover:bg-neg/10 hover:text-neg"
                    >
                      <Trash2 size={15} strokeWidth={1.5} />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <form
            className="flex flex-col gap-3 rounded-[14px] border border-line bg-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              run(create({ name }));
            }}
          >
            <h2 className="font-medium">Run a new campaign</h2>
            <Field label="Campaign name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Curse of the Hollow Crown"
                required
              />
            </Field>
            <Button type="submit" variant="primary">
              Create as DM
            </Button>
          </form>
          <form
            className="flex flex-col gap-3 rounded-[14px] border border-line bg-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              run(join({ joinCode: code }));
            }}
          >
            <h2 className="font-medium">Join a table</h2>
            <Field label="Join code">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="K7Q2XM"
                maxLength={6}
                className="tracking-[0.12em] uppercase tabular-nums"
                required
              />
            </Field>
            <Button type="submit">Join as player</Button>
          </form>
        </div>
        {error && <p className="mt-4 text-[13px] text-neg">{error}</p>}

        <h2 className="mt-12 font-medium">Tools</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <button
            onClick={() => setHomeDice(!homeDice)}
            aria-expanded={homeDice}
            className="flex items-center gap-3 rounded-[14px] border border-line bg-card p-5 text-left transition-colors hover:bg-raised"
          >
            <img
              src="/d20.svg"
              alt=""
              width={22}
              height={22}
              className="shrink-0"
            />
            <span className="flex-1">
              <span className="block font-medium">Roll dice</span>
              <span className="block text-[13px] text-fg3">
                3D dice, hit points and ability scores
              </span>
            </span>
            <ChevronRight size={16} strokeWidth={1.5} className="text-fg3" />
          </button>
          <button
            onClick={() => setBrowse("pointbuy")}
            className="flex items-center gap-3 rounded-[14px] border border-line bg-card p-5 text-left transition-colors hover:bg-raised"
          >
            <Calculator
              size={18}
              strokeWidth={1.5}
              className="shrink-0 text-fg2"
            />
            <span className="flex-1">
              <span className="block font-medium">Point buy</span>
              <span className="block text-[13px] text-fg3">
                Spend 27 points on ability scores
              </span>
            </span>
            <ChevronRight size={16} strokeWidth={1.5} className="text-fg3" />
          </button>
          <a
            href="/character-sheet.pdf"
            download="5e character sheet.pdf"
            className="flex items-center gap-3 rounded-[14px] border border-line bg-card p-5 text-left transition-colors hover:bg-raised"
          >
            <FileDown
              size={18}
              strokeWidth={1.5}
              className="shrink-0 text-fg2"
            />
            <span className="flex-1">
              <span className="block font-medium">Character sheet</span>
              <span className="block text-[13px] text-fg3">
                Fillable PDF. Import it into your sheet in a campaign
              </span>
            </span>
          </a>
        </div>

        <h2 className="mt-12 font-medium">Rules reference</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {(
            [
              ["spells", BookOpen, "Spells", "Every spell, by level or class"],
              [
                "items",
                Sword,
                "Catalog",
                "Weapons, armor, gear and magic items",
              ],
            ] as const
          ).map(([k, Icon, title, sub]) => (
            <button
              key={k}
              onClick={() => setBrowse(k)}
              className="flex items-center gap-3 rounded-[14px] border border-line bg-card p-5 text-left transition-colors hover:bg-raised"
            >
              <Icon size={18} strokeWidth={1.5} className="shrink-0 text-fg2" />
              <span className="flex-1">
                <span className="block font-medium">{title}</span>
                <span className="block text-[13px] text-fg3">{sub}</span>
              </span>
              <ChevronRight size={16} strokeWidth={1.5} className="text-fg3" />
            </button>
          ))}
        </div>
        {browse === "items" && <Catalog onClose={() => setBrowse(null)} />}
        {browse === "spells" && (
          <Dialog label="Spells" onClose={() => setBrowse(null)}>
            <SpellSearch />
          </Dialog>
        )}
        {browse === "pointbuy" && (
          <Dialog label="Point buy" onClose={() => setBrowse(null)}>
            <h2 className="mb-1 font-medium">Point buy</h2>
            <PointBuy />
          </Dialog>
        )}
        {editing && (
          <Dialog
            label="Rename campaign"
            onClose={() => !editing.busy && setEditing(null)}
          >
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!editing.draft.trim() || editing.busy) return;
                setEditing((s) => s && { ...s, busy: true, error: null });
                rename({ campaignId: editing.id, name: editing.draft }).then(
                  () => setEditing(null),
                  (err) =>
                    setEditing(
                      (s) =>
                        s && { ...s, busy: false, error: errorText(err) },
                    ),
                );
              }}
            >
              <h2 className="font-medium">Rename campaign</h2>
              <Field label="Campaign name">
                <input
                  value={editing.draft}
                  maxLength={60}
                  disabled={editing.busy}
                  autoFocus
                  onChange={(e) =>
                    setEditing((s) => s && { ...s, draft: e.target.value })
                  }
                />
              </Field>
              {editing.error && (
                <p className="text-[13px] text-neg">{editing.error}</p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={editing.busy}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={
                    editing.busy ||
                    !editing.draft.trim() ||
                    editing.draft.trim() === editing.name
                  }
                >
                  {editing.busy ? "Saving" : "Save"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
        {deleting && (
          <Dialog
            label="Delete campaign"
            onClose={() => !deleting.busy && setDeleting(null)}
          >
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  deleting.typed.trim() !== deleting.name ||
                  deleting.busy
                )
                  return;
                setDeleting((s) => s && { ...s, busy: true, error: null });
                remove({
                  campaignId: deleting.id,
                  confirmName: deleting.typed,
                }).then(
                  () => setDeleting(null),
                  (err) =>
                    setDeleting(
                      (s) =>
                        s && { ...s, busy: false, error: errorText(err) },
                    ),
                );
              }}
            >
              <h2 className="font-medium">Delete campaign</h2>
              <p className="text-[13px] text-fg2">
                This deletes{" "}
                <span className="font-medium text-fg">{deleting.name}</span> for
                everyone: the map, images, tokens, characters and the whole
                chat. Players lose access. It can&apos;t be undone.
              </p>
              <Field label={`Type "${deleting.name}" to confirm`}>
                <input
                  value={deleting.typed}
                  disabled={deleting.busy}
                  autoComplete="off"
                  autoFocus
                  onChange={(e) =>
                    setDeleting((s) => s && { ...s, typed: e.target.value })
                  }
                />
              </Field>
              {deleting.error && (
                <p className="text-[13px] text-neg">{deleting.error}</p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deleting.busy}
                  onClick={() => setDeleting(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    deleting.typed.trim() !== deleting.name || deleting.busy
                  }
                  className="bg-neg text-white hover:opacity-90"
                >
                  {deleting.busy ? "Deleting" : "Delete forever"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
        {changingPassword && (
          <Dialog
            label="Change password"
            onClose={() => !changingPassword.busy && setChangingPassword(null)}
          >
            {changingPassword.done ? (
              <div className="flex flex-col gap-3">
                <h2 className="font-medium">Password updated</h2>
                <p className="text-[13px] text-fg2">
                  Password updated.
                  {changingPassword.signOutOthers
                    ? " All other devices have been signed out."
                    : ""}
                </p>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setChangingPassword(null)}
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (changingPassword.busy) return;
                  const { current, next, confirm, signOutOthers } =
                    changingPassword;
                  if (next !== confirm) {
                    setChangingPassword(
                      (s) => s && { ...s, error: "New passwords don't match" },
                    );
                    return;
                  }
                  if (next === current) {
                    setChangingPassword(
                      (s) =>
                        s && {
                          ...s,
                          error: "Pick a different new password",
                        },
                    );
                    return;
                  }
                  setChangingPassword(
                    (s) => s && { ...s, busy: true, error: null },
                  );
                  void changePassword({
                    currentPassword: current,
                    newPassword: next,
                    signOutOtherSessions: signOutOthers,
                  }).then(
                    (res) => {
                      if (res.success) {
                        setChangingPassword(
                          (s) => s && { ...s, busy: false, done: true },
                        );
                      } else {
                        setChangingPassword(
                          (s) =>
                            s && {
                              ...s,
                              busy: false,
                              error: passwordChangeError(res.userError),
                            },
                        );
                      }
                    },
                    (err) =>
                      setChangingPassword(
                        (s) =>
                          s && { ...s, busy: false, error: errorText(err) },
                      ),
                  );
                }}
              >
                <h2 className="font-medium">Change password</h2>
                <Field label="Current password">
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={changingPassword.current}
                    disabled={changingPassword.busy}
                    autoFocus
                    required
                    onChange={(e) =>
                      setChangingPassword(
                        (s) => s && { ...s, current: e.target.value },
                      )
                    }
                  />
                </Field>
                <Field label="New password">
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={DEFAULT_MIN_PASSWORD_LENGTH}
                    value={changingPassword.next}
                    disabled={changingPassword.busy}
                    required
                    onChange={(e) =>
                      setChangingPassword(
                        (s) => s && { ...s, next: e.target.value },
                      )
                    }
                  />
                </Field>
                <Field label="Confirm new password">
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={changingPassword.confirm}
                    disabled={changingPassword.busy}
                    required
                    onChange={(e) =>
                      setChangingPassword(
                        (s) => s && { ...s, confirm: e.target.value },
                      )
                    }
                  />
                </Field>
                <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-fg2">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--color-accent)]"
                    checked={changingPassword.signOutOthers}
                    disabled={changingPassword.busy}
                    onChange={(e) =>
                      setChangingPassword(
                        (s) => s && { ...s, signOutOthers: e.target.checked },
                      )
                    }
                  />
                  Sign out all other devices
                </label>
                {changingPassword.error && (
                  <p className="text-[13px] text-neg" role="alert">
                    {changingPassword.error}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={changingPassword.busy}
                    onClick={() => setChangingPassword(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={
                      changingPassword.busy ||
                      !changingPassword.current ||
                      !changingPassword.next ||
                      !changingPassword.confirm
                    }
                  >
                    {changingPassword.busy ? "Updating" : "Update password"}
                  </Button>
                </div>
              </form>
            )}
          </Dialog>
        )}
      </main>
      {/* Beside the page on wide screens, like the table's sidebar; below it on narrow ones. */}
      {/* Kept mounted while minimised so the roll history survives. */}
      <aside
        inert={!homeDice}
        className={`fixed inset-y-0 right-0 z-40 w-full max-w-[26rem] overflow-y-auto border-l border-line bg-deep px-5 pt-6 pb-16 shadow-[0_12px_32px_rgba(0,0,0,0.5)] transition-transform duration-300 ease-out motion-reduce:transition-none xl:shadow-none ${homeDice ? "" : "translate-x-full"}`}
      >
        <div className="flex h-12 items-center justify-between">
          <h2 className="font-medium">Roll dice</h2>
          <button
            aria-label="Minimise the dice roller"
            title="Minimise"
            onClick={() => setHomeDice(false)}
            className="grid size-8 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg"
          >
            <PanelRightClose size={18} strokeWidth={1.5} />
          </button>
        </div>
        <HomeDice />
      </aside>
    </div>
  );
}

// SpellSearch is a sidebar panel at the table; on the homepage it opens in a dialog, as does point buy.
function Dialog({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-deep/60 p-4"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-label={label}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-[14px] border border-line bg-card p-4 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
      >
        <button
          aria-label="Close"
          onClick={onClose}
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-[8px] text-fg2 hover:bg-raised hover:text-fg"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
        {children}
      </div>
    </div>
  );
}

// A deleted campaign (or one you were removed from) makes its queries fail; show a way out
// instead of a blank page.
class TableGuard extends Component<
  { children: ReactNode; onLeave: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <div className="flex max-w-90 flex-col items-start gap-4">
          <Logo />
          <h1 className="mt-6 font-serif text-[32px] leading-[1.1]">
            This campaign isn't available
          </h1>
          <p className="text-fg2">
            It was deleted by its DM, or you're no longer one of its players.
          </p>
          <Button variant="primary" onClick={this.props.onLeave}>
            Back to campaigns
          </Button>
        </div>
      </main>
    );
  }
}
