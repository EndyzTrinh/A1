import SearchBar from './SearchBar';

// P01 – Trang chủ (bản khung; MB01-37 hoàn thiện theo Figma)
export default function HomePage() {
  return (
    <section className="bg-moss-900 pb-16 pt-20 text-cream">
      <div className="mx-auto max-w-6xl px-4">
        <p className="text-sm uppercase tracking-[0.3em] text-brass-500">Boutique Hotel · Sài Gòn</p>
        <h1 className="mt-4 max-w-2xl font-display text-5xl leading-tight">
          Nơi những ngày thảnh thơi bắt đầu từ một câu chuyện.
        </h1>
        <p className="mt-4 max-w-xl text-cream/80">
          Đặt phòng trực tiếp, giá tốt nhất và trợ lý AI sẵn sàng tư vấn 24/7.
        </p>
        <div className="mt-10 text-moss-900">
          <SearchBar />
        </div>
      </div>
    </section>
  );
}
