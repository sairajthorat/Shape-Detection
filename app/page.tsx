import MainStudio from "@/components/sections/MainStudio";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-zinc-950 text-zinc-50 relative overflow-x-hidden" id="main-content">
      {/* Decorative premium background meshes */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-cyan-900/10 blur-[120px] pointer-events-none select-none z-0"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[55vw] h-[55vw] rounded-full bg-purple-900/10 blur-[130px] pointer-events-none select-none z-0"></div>
      
      {/* Dynamic studio canvas & analyzer board */}
      <div className="z-10 flex flex-col flex-1 py-4 md:py-8 justify-center items-center">
        <MainStudio />
      </div>

      {/* Semantic Footer */}
      <footer className="w-full text-center py-6 border-t border-zinc-900/80 text-[10px] font-mono text-zinc-600 tracking-wider z-10">
        © {new Date().getFullYear()} ANTIGRAVITY ENGINE. ALL VECTOR CALCULATIONS REGISTERED LOCALHOST.
      </footer>
    </main>
  );
}
