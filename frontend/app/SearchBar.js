/** Thanh tìm phòng: form GET tới /phong, giữ giá trị đang chọn (FR03.01). */
export default function SearchBar({ values = {} }) {
  const field = 'mt-1 w-full rounded border border-moss-900/20 bg-white px-3 py-2';
  return (
    <form action="/phong" className="grid gap-3 rounded-lg bg-white/90 p-4 shadow md:grid-cols-5">
      <label className="text-sm">Ngày nhận phòng
        <input type="date" name="checkin" defaultValue={values.checkin} className={field} />
      </label>
      <label className="text-sm">Ngày trả phòng
        <input type="date" name="checkout" defaultValue={values.checkout} className={field} />
      </label>
      <label className="text-sm">Người lớn
        <input type="number" name="adults" min="1" max="20" defaultValue={values.adults || 2} className={field} />
      </label>
      <label className="text-sm">Trẻ em
        <input type="number" name="children" min="0" max="20" defaultValue={values.children || 0} className={field} />
      </label>
      <button type="submit" className="self-end rounded bg-moss-900 px-4 py-2 text-cream hover:bg-brass-700">
        Kiểm tra phòng trống
      </button>
    </form>
  );
}
