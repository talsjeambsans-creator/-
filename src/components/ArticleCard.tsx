import { BookOpen, Heart, Trash2, Volume2 } from "lucide-react";
import { useState } from "react";
import { KhmerArticle } from "../types";

interface ArticleCardProps {
  article: KhmerArticle;
  isFavorite: boolean;
  onOpenArticle: (article: KhmerArticle) => void;
  onToggleFavorite: (articleId: string) => void;
  onDeleteCustom?: (articleId: string) => void;
}

export function ArticleCard({
  article,
  isFavorite,
  onOpenArticle,
  onToggleFavorite,
  onDeleteCustom,
}: ArticleCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD3] bg-white transition-colors hover:border-[#C7BFA9] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:hover:border-[#44403C]">
      <div>
        {article.imageUrl && !imgFailed ? (
          <button
            type="button"
            onClick={() => onOpenArticle(article)}
            className="block aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#F2EDE4] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:bg-[#2A2621]"
          >
            <img
              src={article.imageUrl}
              alt={article.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenArticle(article)}
            className="flex aspect-[4/3] w-full cursor-pointer flex-col items-start justify-end bg-gradient-to-br from-[#F2EDE4] via-[#FBF9F5] to-[#E8E0D3] p-6 text-left transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:from-[#25221E] dark:via-[#1E1C19] dark:to-[#2D2923]"
          >
            <BookOpen
              className="mb-3 h-7 w-7 text-[#1E3A8A] opacity-80 dark:text-[#60A5FA]"
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-[#78716C] dark:text-[#A8A29E]">
              {article.category}
            </span>
          </button>
        )}

        <div className="space-y-2.5 p-5">
          {/* Unboxed metadata line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#78716C] dark:text-[#A8A29E]">
            <span className="font-medium text-[#57534E] dark:text-[#D6D3D1]">
              {article.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{article.readingMinutes} នាទី</span>
            <span aria-hidden="true">·</span>
            <span>{article.audienceKh}</span>
          </div>

          <button
            type="button"
            onClick={() => onOpenArticle(article)}
            className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
          >
            <h3 className="font-khmer-serif text-lg font-bold leading-snug text-[#1C1917] transition-colors group-hover:text-[#1E3A8A] dark:text-[#F5F2EB] dark:group-hover:text-[#60A5FA]">
              {article.title}
            </h3>
          </button>

          <p className="line-clamp-2 text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
            {article.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[#F2EDE4] px-5 py-3.5 dark:border-[#2C2924]">
        <button
          type="button"
          onClick={() => onOpenArticle(article)}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#F2EDE4] px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#1E3A8A] hover:text-white focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:bg-[#2A2621] dark:text-[#F5F2EB] dark:hover:bg-[#2563EB]"
        >
          <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>អាន និងស្តាប់</span>
        </button>

        <div className="flex items-center gap-1.5">
          {article.isCustom && onDeleteCustom && (
            <button
              type="button"
              onClick={() => onDeleteCustom(article.id)}
              aria-label={`លុបអត្ថបទ ${article.title}`}
              className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-[#78716C] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#A8A29E] dark:hover:bg-[#450A0A] dark:hover:text-[#FCA5A5]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleFavorite(article.id)}
            aria-label={
              isFavorite
                ? `ដក ${article.title} ចេញពីអត្ថបទចូលចិត្ត`
                : `រក្សាទុក ${article.title} ជាអត្ថបទចូលចិត្ត`
            }
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309] ${
              isFavorite
                ? "border-[#D97706] bg-[#FEF3C7] text-[#92400E] dark:border-[#B45309] dark:bg-[#451A03] dark:text-[#FDE68A]"
                : "border-[#E5DFD3] bg-transparent text-[#57534E] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#A8A29E] dark:hover:bg-[#2A2621]"
            }`}
          >
            <Heart
              className={`h-4 w-4 shrink-0 ${isFavorite ? "fill-current" : ""}`}
              aria-hidden="true"
            />
            <span>{isFavorite ? "បានរក្សាទុក" : "រក្សាទុក"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
