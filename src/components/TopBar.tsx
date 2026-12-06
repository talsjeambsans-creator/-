import { Plus } from "lucide-react";

export type AppSection = "library" | "studio" | "drama" | "favorites" | "voices" | "reader";

interface TopBarProps {
  activeSection: AppSection;
  favoriteCount: number;
  onNavigate: (section: "library" | "studio" | "drama" | "favorites" | "voices") => void;
  onOpenNewArticle: () => void;
}

export function TopBar({
  activeSection,
  favoriteCount,
  onNavigate,
  onOpenNewArticle,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5DFD3] bg-[#FBF9F5]/95 backdrop-blur-sm dark:border-[#2C2924] dark:bg-[#141311]/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate("library")}
          className="cursor-pointer whitespace-nowrap shrink-0 text-left font-khmer-serif text-xl font-bold tracking-tight text-[#1C1917] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:text-[#F5F2EB] dark:focus-visible:outline-[#60A5FA]"
        >
          រស្មីអាន
        </button>

        {/* Zone 2: Concise single-line text nav links */}
        <nav
          aria-label="ម៉ឺនុយចម្បង"
          className="flex items-center gap-5 overflow-x-auto text-sm font-medium sm:gap-7 sm:text-[15px]"
        >
          <button
            type="button"
            onClick={() => onNavigate("library")}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
              activeSection === "library" || activeSection === "reader"
                ? "border-[#1E3A8A] text-[#1E3A8A] dark:border-[#60A5FA] dark:text-[#60A5FA]"
                : "border-transparent text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
            }`}
          >
            បណ្ណាល័យ
          </button>

          <button
            type="button"
            onClick={() => onNavigate("studio")}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
              activeSection === "studio"
                ? "border-[#1E3A8A] text-[#1E3A8A] dark:border-[#60A5FA] dark:text-[#60A5FA]"
                : "border-transparent text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
            }`}
          >
            បង្កើតសំឡេង
          </button>

          <button
            type="button"
            onClick={() => onNavigate("drama")}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
              activeSection === "drama"
                ? "border-[#1E3A8A] text-[#1E3A8A] dark:border-[#60A5FA] dark:text-[#60A5FA]"
                : "border-transparent text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
            }`}
          >
            បញ្ចូលសំឡេងរឿង
          </button>

          <button
            type="button"
            onClick={() => onNavigate("favorites")}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
              activeSection === "favorites"
                ? "border-[#1E3A8A] text-[#1E3A8A] dark:border-[#60A5FA] dark:text-[#60A5FA]"
                : "border-transparent text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
            }`}
          >
            អត្ថបទចូលចិត្ត{" "}
            <span className="font-mono-tabular text-xs opacity-75">
              ({favoriteCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("voices")}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
              activeSection === "voices"
                ? "border-[#1E3A8A] text-[#1E3A8A] dark:border-[#60A5FA] dark:text-[#60A5FA]"
                : "border-transparent text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
            }`}
          >
            ស្ទីលសំឡេង
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenNewArticle}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">បញ្ចូលអត្ថបទថ្មី</span>
            <span className="sm:hidden">បន្ថែម</span>
          </button>
        </div>
      </div>
    </header>
  );
}
