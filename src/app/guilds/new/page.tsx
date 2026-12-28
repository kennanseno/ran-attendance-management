import { ShieldCheck } from "lucide-react";
import { CreateGuildForm } from "@/components/create-guild-form";

export default function NewGuildPage() {
  return (
    <main className="guild-auth-bg page-enter grid min-h-screen place-items-center px-5 text-[#edf4ff]">
      <section className="app-panel w-full max-w-md p-6 shadow-2xl shadow-black/30">
        <div className="mb-6 flex items-center gap-3 border-b border-white/[0.08] pb-5">
          <div className="grid size-9 place-items-center rounded-md border border-sky-300/20 bg-sky-400/10 text-sky-300"><ShieldCheck size={18} /></div>
          <div><h1 className="text-base font-semibold">Create a guild</h1><p className="mt-1 text-xs text-[#91a1bc]">You will become the guild owner</p></div>
        </div>
        <CreateGuildForm />
      </section>
    </main>
  );
}
