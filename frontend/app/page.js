import Link from 'next/link';
import SearchBar from './SearchBar';
import Icon from '@/components/Icon';
import RoomImage from '@/components/RoomImage';
import { apiGet, formatVnd } from '@/lib/api';

// P01 – Trang chủ (MB01-37), theo Figma "05 · UI – Desktop / P01" và "06 · UI – Mobile / P01".
// Câu chữ lấy từ đặc tả; hạng phòng nổi bật lấy từ API MB01-85 (sort=popular).

const AMENITIES = [
  { img: '/images/site/restaurant.jpg', title: 'Bếp Mộc', text: 'Ăn sáng 6:30–10:00 · à la carte 11:00–22:00.' },
  { img: '/images/site/spa.jpg', title: 'Lam Spa & xông hơi', text: 'Tầng 7 · mở cửa 9:00–22:00.' },
  { img: '/images/site/rooftop.jpg', title: 'Rooftop bar & hồ bơi tràn', text: 'Tầng 8 · mở cửa 16:00–23:30.' },
];

const REVIEWS = [
  { name: 'Minh Anh', from: 'Hà Nội', text: 'Phòng đẹp như trong ảnh, nhân viên chu đáo. Đặt trực tiếp còn được tặng bữa sáng.' },
  { name: 'Daniel K.', from: 'Úc', text: 'Quiet, stylish rooms right in District 1. The AI concierge answered my questions instantly.' },
  { name: 'Thu Trang', from: 'Đà Nẵng', text: 'Ban công nhìn xuống phố rất thích, sáng ra uống cà phê rất chill.' },
];

function Section({ id, num, label, title, children, className = '' }) {
  return (
    <section id={id} className={`scroll-mt-20 py-14 md:py-24 ${className}`}>
      <div className="mx-auto max-w-[1200px] px-5 md:px-6">
        <p className="eyebrow">{num} / {label}</p>
        <h2 className="mt-3 max-w-2xl font-display text-[32px] font-semibold leading-tight text-moss-900 md:text-[44px]">{title}</h2>
        {children}
      </div>
    </section>
  );
}

export default async function HomePage() {
  const rooms = await apiGet('/api/room-types', { sort: 'popular', pageSize: '3' });
  const featured = rooms.ok ? rooms.body.data : [];

  return (
    <>
      {/* Hero toàn màn hình, overlay tối 35% để chữ đạt tương phản */}
      <section className="relative flex min-h-[640px] items-end overflow-hidden pb-10 pt-28 text-cream md:min-h-[760px] md:pb-0 md:pt-0 lg:items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/site/home-hero.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-black/45" />
        <div className="relative mx-auto w-full max-w-[1200px] px-5 md:px-6">
          <p className="eyebrow !text-brass-500">Boutique Hotel · Quận 1, Sài Gòn</p>
          <h1 className="mt-4 max-w-3xl font-display text-[40px] font-semibold leading-[1.1] md:text-[64px]">
            Một góc Đông Dương, trọn vẹn bình yên.
          </h1>
          <p className="mt-4 max-w-xl text-base text-cream/90 md:text-lg">
            Những căn phòng kể chuyện Sài Gòn xưa giữa nhịp phố hôm nay.
          </p>
          <div className="mt-8 md:mt-12">
            <SearchBar floating />
          </div>
        </div>
      </section>

      <Section id="cau-chuyen" num="01" label="Câu chuyện" title="Nơi phố thị chậm lại một nhịp.">
        <div className="mt-8 grid items-center gap-8 md:grid-cols-2 md:gap-16">
          <div className="space-y-4 text-base leading-relaxed text-ink-2 md:text-lg">
            <p>
              The Myst Dong Khoi là khách sạn boutique nằm trên con phố Đồng Khởi, nơi kiến trúc Đông Dương gặp gỡ nhịp sống Sài Gòn hôm nay.
              Gỗ ấm, mây tre, đèn lồng và cây xanh tạo nên một không gian chậm rãi giữa trung tâm thành phố.
            </p>
            <p>Mỗi hạng phòng kể một câu chuyện riêng, từ ban công nhìn xuống phố đến suite ngập ánh chiều.</p>
            <Link href="/phong" className="btn-ghost">Khám phá phòng nghỉ <Icon name="caretRight" size={16} /></Link>
          </div>
          <div className="aspect-[4/5] overflow-hidden rounded-lg md:aspect-[3/4]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/site/story.jpg" alt="Sảnh khách sạn với nội thất gỗ và đèn lồng" loading="lazy" className="h-full w-full object-cover" />
          </div>
        </div>
      </Section>

      <Section num="02" label="Phòng nghỉ" title="Không gian cho những ngày thảnh thơi." className="bg-cream">
        {!rooms.ok && <p className="mt-6 rounded bg-ivory p-4 text-error">{rooms.body.error?.message}</p>}
        <div className="-mx-5 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0">
          {featured.map((r) => (
            <Link key={r.id} href={`/phong/${r.slug}`} className="lift group block w-[80%] shrink-0 snap-start overflow-hidden rounded-lg bg-ivory md:w-auto">
              <div className="aspect-[4/3] overflow-hidden"><RoomImage src={r.coverImage} alt={r.name} className="transition duration-300 group-hover:scale-105" /></div>
              <div className="p-5">
                <h3 className="font-display text-2xl font-semibold text-moss-900">{r.name}</h3>
                <p className="mt-1 text-sm text-ink-2">{r.areaM2} m² · {r.capacity.adults} khách{r.hasBalcony ? ' · Ban công' : ''}</p>
                <p className="mt-3 text-sm text-ink-2">Từ <span className="text-lg font-semibold text-brass-800">{formatVnd(r.priceFrom)}</span>/đêm</p>
              </div>
            </Link>
          ))}
        </div>
        <Link href="/phong" className="btn-secondary mt-8">Xem tất cả phòng</Link>
      </Section>

      <Section id="tien-ich" num="03" label="Tiện ích" title="Tận hưởng theo cách của riêng bạn.">
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {AMENITIES.map((a) => (
            <article key={a.title} className="group">
              <div className="aspect-[4/3] overflow-hidden rounded-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.img} alt={a.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              </div>
              <h3 className="mt-4 font-display text-2xl font-semibold text-moss-900">{a.title}</h3>
              <p className="mt-1 text-ink-2">{a.text}</p>
            </article>
          ))}
        </div>
      </Section>

      <section id="uu-dai" className="scroll-mt-20 bg-moss-900 py-14 text-cream md:py-20">
        <div className="mx-auto grid max-w-[1200px] items-center gap-6 px-5 md:grid-cols-[1fr_auto] md:px-6">
          <div>
            <p className="eyebrow !text-brass-500">04 / Ưu đãi đặt trực tiếp</p>
            <h2 className="mt-3 font-display text-[32px] font-semibold leading-tight md:text-[44px]">Đặt trực tiếp, nhận nhiều hơn</h2>
            <p className="mt-2 text-cream/80">Giảm 10% với mã <strong className="text-brass-500">DIRECT10</strong> · giá tốt nhất · nâng hạng khi còn phòng · hủy miễn phí trước 48 giờ.</p>
          </div>
          <Link href="/phong" className="btn-primary">Đặt phòng ngay</Link>
        </div>
      </section>

      <Section num="05" label="Khách nói về chúng tôi" title="4,8/5 từ 320 đánh giá">
        <div className="-mx-5 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:px-0">
          {REVIEWS.map((r) => (
            <figure key={r.name} className="w-[85%] shrink-0 snap-start rounded-lg border border-line bg-ivory p-6 md:w-auto">
              <p aria-label="5 trên 5 sao" className="text-brass-700">★★★★★</p>
              <blockquote className="mt-3 text-ink-2">“{r.text}”</blockquote>
              <figcaption className="mt-4 text-sm font-semibold text-moss-900">{r.name} · <span className="font-normal text-ink-2">{r.from}</span></figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section id="vi-tri" num="06" label="Vị trí" title="Tìm đường đến The Myst Dong Khoi." className="bg-cream">
        <div className="mt-8 grid gap-6 md:grid-cols-[1fr_1.4fr]">
          <ul className="space-y-3 text-ink-2">
            <li className="flex gap-3"><Icon name="mapPin" className="mt-0.5 text-brass-700" /> Đường Đồng Khởi, Quận 1, TP. Hồ Chí Minh</li>
            <li className="flex gap-3"><Icon name="phone" className="mt-0.5 text-brass-700" /> Hotline 028 xxxx xxxx · Lễ tân 24/7</li>
            <li>Nhà thờ Đức Bà 450 m · Chợ Bến Thành 1,2 km · Sân bay Tân Sơn Nhất 7 km</li>
          </ul>
          <iframe
            title="Bản đồ vị trí khách sạn"
            src="https://www.openstreetmap.org/export/embed.html?bbox=106.700%2C10.772%2C106.708%2C10.779&layer=mapnik"
            loading="lazy"
            className="aspect-[16/10] w-full rounded-lg border border-line"
          />
        </div>
      </Section>
    </>
  );
}
