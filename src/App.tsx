import { Authenticated, AuthLoading, Unauthenticated, useMutation, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { DEFAULT_MIN_PASSWORD_LENGTH } from "@convex-dev/auth/methods/username-password";
import {
  type SignInWithUsernamePasswordResult,
  type SignUpWithUsernamePasswordResult,
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { useOauth, useSignInWithGoogle } from "@convex-dev/auth/methods/google/react";
import { useEffect, useState } from "react";
import { ChevronRight, LogOut } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Table } from "./Table";
import { Button, Field, Logo } from "./ui";
import { errorText } from "./errors";

// Route lives in the hash: "#/c/<campaignId>" opens a table, anything else is the lobby.
function useCampaignRoute() {
  const read = () => (location.hash.match(/^#\/c\/(\w+)$/)?.[1] ?? null) as Id<"campaigns"> | null;
  const [id, setId] = useState(read);
  useEffect(() => {
    const on = () => setId(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return [id, (next: Id<"campaigns"> | null) => (location.hash = next ? `/c/${next}` : "")] as const;
}

export default function App() {
  const [campaignId, open] = useCampaignRoute();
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
            <Table key={campaignId} campaignId={campaignId} onLeave={() => open(null)} />
          ) : (
            <Lobby onOpen={open} />
          )}
        </NameGate>
      </Authenticated>
    </>
  );
}

// Google accounts (and old email-as-username accounts) pick a public name once.
function NameGate({ children }: { children: React.ReactNode }) {
  const me = useQuery(api.users.me);
  const setName = useMutation(api.users.setName);
  const [name, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (me === undefined) return <div className="grid h-dvh place-items-center text-fg3">Loading</div>;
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
        <h1 className="mt-10 mb-2 font-serif text-[40px] leading-[1.08] tracking-[-0.01em]">What should the table call you</h1>
        <Field label="Username, shown to other players">
          <input value={name} onChange={(e) => setValue(e.target.value)} placeholder="e.g. pibe" maxLength={24} autoFocus required />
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
  const { signIn: google } = useSignInWithGoogle(api.auth);
  const { flowError } = useOauth();
  const [googleStartError, setGoogleStartError] = useState<string | null>(null);
  const googleError =
    googleStartError ??
    (flowError === null
      ? null
      : flowError.error === "ACCESS_DENIED"
        ? "Google sign-in was cancelled"
        : flowError.error === "EXPIRED"
          ? "That sign-in took too long, try again"
          : "Google sign-in failed, try again");
  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-90">
        <Logo />
        <h1 className="mt-10 font-serif text-[40px] leading-[1.08] tracking-[-0.01em]">
          Your table is ready
        </h1>
        <p className="mt-3 text-[15px] leading-[22px] text-fg2">
          Run campaigns with a shared map, live tokens and dice everyone can trust
        </p>
        <Button
          variant="primary"
          size="lg"
          className="mt-8 w-full"
          disabled={pending}
          onClick={() => {
            setGoogleStartError(null);
            void google().then((r) => {
              if (r.status === "error") setGoogleStartError("Couldn't reach Google, try again");
            });
          }}
        >
          <GoogleMark />
          Continue with Google
        </Button>
        {googleError && <p className="mt-3 text-[13px] text-neg">{googleError}</p>}
        <div className="mt-8 flex items-center gap-3 text-[12px] text-fg3">
          <span className="h-px flex-1 bg-line" />
          or with a username
          <span className="h-px flex-1 bg-line" />
        </div>
        <form
          className="mt-6 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            // Usernames are shown to everyone at the table, so keep emails out of them.
            if (flow === "signUp" && username.includes("@"))
              return setError("Pick a name, not an email. Other players see your username");
            void (flow === "signIn" ? signIn : signUp)({ username, password }).then((r) => {
              if (r.status !== "complete") setError(authError(r.userError));
            });
          }}
        >
          <Field label={flow === "signUp" ? "Username, shown to other players" : "Username"}>
            <input
              autoComplete="username"
              placeholder={flow === "signUp" ? "e.g. pibe" : undefined}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              disabled={pending}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              autoComplete={flow === "signIn" ? "current-password" : "new-password"}
              minLength={flow === "signUp" ? DEFAULT_MIN_PASSWORD_LENGTH : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={pending}
            />
          </Field>
          {error && <p className="text-[13px] text-neg">{error}</p>}
          <Button type="submit" variant="primary" size="lg" disabled={pending} className="mt-2">
            {flow === "signIn" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <p className="mt-6 text-[13px] text-fg3">
          {flow === "signIn" ? "New here?" : "Have an account?"}{" "}
          <button
            className="text-fg2 underline underline-offset-4 transition-colors hover:text-fg"
            onClick={() => {
              setFlow(flow === "signIn" ? "signUp" : "signIn");
              setError(null);
            }}
          >
            {flow === "signIn" ? "Create an account" : "Sign in"}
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
      return "No account with that username";
    case "INVALID_CREDENTIALS":
      return "Wrong username or password";
    case "RATE_LIMITED":
      return `Too many attempts, try again in ${Math.ceil(e.retryAfterMs / 1000)}s`;
    case "USERNAME_TAKEN":
      return "That username is taken";
    case "USERNAME_TOO_SHORT":
      return `Username needs at least ${e.minimumLength} characters`;
    case "USERNAME_TOO_LONG":
      return `Username can be at most ${e.maximumLength} characters`;
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Username can't start or end with a space";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "Username has characters that aren't allowed";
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

function Lobby({ onOpen }: { onOpen: (id: Id<"campaigns">) => void }) {
  const campaigns = useQuery(api.campaigns.mine);
  const create = useMutation(api.campaigns.create);
  const join = useMutation(api.campaigns.join);
  const { signOut } = useAuthActions();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = (p: Promise<Id<"campaigns">>) => {
    setError(null);
    p.then(onOpen, (e) => setError(errorText(e)));
  };

  return (
    <main className="mx-auto max-w-180 px-4 pt-6 pb-16 sm:px-8">
      <header className="flex h-12 items-center justify-between">
        <Logo />
        <Button onClick={() => void signOut()}>
          <LogOut size={16} strokeWidth={1.5} />
          Sign out
        </Button>
      </header>

      <h1 className="mt-16 text-[32px] leading-[1.15] font-medium">Campaigns</h1>

      <section className="mt-8 overflow-hidden rounded-[14px] border border-line bg-card">
        {campaigns === undefined ? (
          <p className="px-5 py-4 text-fg3">Loading</p>
        ) : campaigns.length === 0 ? (
          <p className="px-5 py-4 text-fg2">No campaigns yet. Start one below or join with a code from your DM.</p>
        ) : (
          campaigns.map((c) => (
            <button
              key={c._id}
              onClick={() => onOpen(c._id)}
              className="flex h-14 w-full items-center gap-3 border-b border-line px-5 text-left transition-colors last:border-b-0 hover:bg-raised"
            >
              <span className="flex-1 truncate text-[15px] font-medium">{c.name}</span>
              <span className="text-[13px] text-fg3">{c.role === "dm" ? "Dungeon Master" : "Player"}</span>
              <ChevronRight size={16} strokeWidth={1.5} className="text-fg3" />
            </button>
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
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Curse of the Hollow Crown" required />
          </Field>
          <Button type="submit" variant="primary">Create as DM</Button>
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
    </main>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4 6.8-10 6.8-17.2z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}
