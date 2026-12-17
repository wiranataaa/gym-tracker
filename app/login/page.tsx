import { Ikon } from "../(app)/_components/Ikon.tsx";
import { LoginButton } from "./LoginButton";

const PESAN: Record<string, string> = {
  tidak_diizinkan: "That Google account’s email doesn’t match OWNER_EMAIL on the server. Check the spelling in Vercel, or use the same Google account.",
  owner_kosong: "OWNER_EMAIL isn’t set on the server. Add it in Vercel (Settings → Environment Variables), then redeploy.",
  gagal: "Sign-in failed. Try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-[1.25rem] bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-300/20">
          <Ikon nama="gym" className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Daily Tracker</h1>
        <p className="mt-2 text-sm text-slate-400">Personal workout, nutrition, and money log.</p>

        {error && (
          <p className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {PESAN[error] ?? PESAN.gagal}
          </p>
        )}

        <LoginButton />
      </div>
    </main>
  );
}
