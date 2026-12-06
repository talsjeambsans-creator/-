import { Heart, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { KhmerArticle } from "../types";

interface CustomArticleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveArticle: (article: KhmerArticle, markFavorite: boolean) => void;
}

const CATEGORIES = [
  "អត្ថបទផ្ទាល់ខ្លួន",
  "រឿងនិទាន",
  "មេរៀន និងការអប់រំ",
  "ព័ត៌មាន និងចំណេះដឹង",
  "សុភាសិត និងគតិបណ្ឌិត",
];

export function CustomArticleModal({
  isOpen,
  onClose,
  onSaveArticle,
}: CustomArticleModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [content, setContent] = useState("");
  const [markFavorite, setMarkFavorite] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanContent = content.trim();

    if (!cleanTitle) {
      setFormError("សូមបញ្ចូលចំណងជើងអត្ថបទ។");
      return;
    }
    if (!cleanContent) {
      setFormError("សូមបញ្ចូលខ្លឹមសារអត្ថបទភាសាខ្មែរ។");
      return;
    }

    const estimatedMinutes = Math.max(1, Math.ceil(cleanContent.length / 600));
    const newArticle: KhmerArticle = {
      id: `custom-${Date.now()}`,
      title: cleanTitle,
      subtitle:
        cleanContent.slice(0, 110) + (cleanContent.length > 110 ? "..." : ""),
      category,
      audienceKh: "អត្ថបទរបស់អ្នក",
      readingMinutes: estimatedMinutes,
      authorOrSource: "បញ្ចូលដោយអ្នកប្រើប្រាស់",
      content: cleanContent,
      isCustom: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    onSaveArticle(newArticle, markFavorite);
    setTitle("");
    setContent("");
    setFormError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-article-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-xl border border-[#E5DFD3] bg-[#FBF9F5] p-6 shadow-xl dark:border-[#2C2924] dark:bg-[#1E1C19]">
        <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-4 dark:border-[#2C2924]">
          <h2
            id="custom-article-modal-title"
            className="font-khmer-serif text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]"
          >
            បញ្ចូលអត្ថបទភាសាខ្មែរថ្មី
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="បិទផ្ទាំងបញ្ចូលអត្ថបទ"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F2EDE4] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:bg-[#2A2621] dark:hover:text-[#F5F2EB]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="custom-title"
              className="block text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]"
            >
              ចំណងជើងអត្ថបទ
            </label>
            <input
              id="custom-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ឧទាហរណ៍៖ អត្ថបទមេរៀនប្រចាំថ្ងៃ ឬរឿងនិទាន..."
              className="w-full rounded-lg border border-[#E5DFD3] bg-white px-3.5 py-2.5 text-base text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="custom-category"
              className="block text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]"
            >
              ប្រភេទអត្ថបទ
            </label>
            <select
              id="custom-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-[#E5DFD3] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="custom-content"
              className="block text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]"
            >
              ខ្លឹមសារអត្ថបទ (បិទភ្ជាប់ ឬវាយអក្សរខ្មែរ)
            </label>
            <textarea
              id="custom-content"
              rows={7}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="សូមបញ្ចូលអត្ថបទភាសាខ្មែរនៅទីនេះ ដើម្បីអាន និងស្តាប់សំឡេងច្បាស់ៗ..."
              className="w-full rounded-lg border border-[#E5DFD3] bg-white px-3.5 py-3 text-base leading-relaxed text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#44403C] dark:text-[#D6D3D1]">
            <input
              type="checkbox"
              checked={markFavorite}
              onChange={(e) => setMarkFavorite(e.target.checked)}
              className="h-4 w-4 rounded border-[#C7BFA9] accent-[#B45309]"
            />
            <Heart className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
            <span>រក្សាទុកក្នុងបញ្ជី «អត្ថបទចូលចិត្ត» ដោយស្វ័យប្រវត្តិ</span>
          </label>

          {formError && (
            <p className="text-sm font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E5DFD3] pt-4 dark:border-[#2C2924]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] cursor-pointer rounded-lg border border-[#E5DFD3] bg-transparent px-4 py-2 text-sm font-medium text-[#57534E] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#A8A29E] dark:hover:bg-[#2A2621]"
            >
              បោះបង់
            </button>
            <button
              type="submit"
              className="min-h-[42px] cursor-pointer rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              រក្សាទុក និងបើកអាន
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
