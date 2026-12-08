/** Khung trang P14 (Đăng nhập · Đăng ký · Quên mật khẩu): ảnh trái, form phải; mobile chỉ còn form. */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-[calc(100vh-88px)] lg:grid-cols-2">
      <div className="relative hidden lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/site/story.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-moss-900/40" />
        <p className="absolute bottom-12 left-12 max-w-sm font-display text-[36px] leading-tight text-cream">
          Một góc Đông Dương, trọn vẹn bình yên.
        </p>
      </div>
      <div className="flex items-start justify-center px-5 py-10 md:items-center md:py-16">
        <div className="w-full max-w-[440px]">
          <h1 className="font-display text-[36px] font-semibold text-moss-900 md:text-[44px]">{title}</h1>
          {subtitle && <p className="mt-2 text-ink-2">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
