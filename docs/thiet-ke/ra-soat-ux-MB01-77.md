# Rà soát UX luồng đặt phòng trực tiếp (MB01-77)

Phạm vi: luồng F1 (tìm và đặt phòng), F2 (đặt qua chatbot), F6 (hết giờ giữ phòng) trên prototype Figma (mục "07 · Prototype") và giao diện đã code ở Sprint 3 (PR #8).

Phương pháp: rà soát theo heuristic (Nielsen) trên prototype, đặc tả SRS 1.1 và code. **Chưa kiểm thử với người dùng thật**; các kết luận cần xác nhận bằng một buổi thử 3–5 người (gợi ý kịch bản ở cuối).

## Kết quả

| # | Bước | Quan sát | Đề xuất | Trạng thái |
|---|---|---|---|---|
| 1 | P01 → P03 | Thanh tìm phòng ngay trên hero, ngày và số khách mặc định sẵn; mobile có thanh đáy "Gọi \| Đặt phòng". | Giữ nguyên. | Đạt |
| 2 | P03 | Có trạng thái không có kết quả, đang tải, chưa chọn ngày; hạng hết phòng làm mờ, gợi ý ngày khác hoặc đặt nhiều phòng. Bộ lọc hướng nhìn có "Hướng sông" trên web và Figma (desktop + bottom sheet mobile). | Giữ nguyên. | Đạt |
| 3 | P03, P04 | Giá hiển thị theo đêm; phí dịch vụ và thuế chỉ ghi chú nhỏ. | Ghi rõ "chưa gồm phí dịch vụ 5% và VAT 10%" cạnh giá ở P03 để khách không bất ngờ khi thanh toán. | Đề xuất |
| 4 | P09 – P11 | Stepper 4 bước, tóm tắt đơn luôn hiện (sticky desktop, accordion mobile), đồng hồ giữ phòng 10 phút. | Desktop đã tách 2 dòng **Phí dịch vụ 5%** và **VAT 10%**; VAT đang tính trên tạm tính. Nhóm cần chốt cách này (backend chưa có phần tính thuế). | Đề xuất |
| 5 | P09 | Dữ liệu dịch vụ thêm có 6 mục, gồm **trả phòng muộn** (đã bổ sung đủ trên Figma desktop, mobile và tablet). Hai mục nhận sớm/trả muộn cần khách sạn xác nhận. | Nhãn "Cần xác nhận" và giải thích phí (đến 14:00 miễn phí nếu có phòng; 14:00–18:00 thu 50% giá đêm; sau 18:00 tính 1 đêm). | Đề xuất |
| 6 | P10 | Đặt không cần tài khoản; mã ưu đãi nhập được ở thanh tìm phòng và tóm tắt đơn. | Tự điền mã đã nhập ở P01 vào P10. | Đề xuất |
| 7 | F6 hết giờ | Modal hết giờ đưa khách về P03. | Giữ thông tin khách đã nhập khi đặt lại cùng phòng. | Đề xuất |
| 8 | P12 | Có mã đơn, QR, thêm vào lịch, gợi ý dịch vụ; trang thất bại có nút thử lại và liên hệ lễ tân. | Giữ nguyên. | Đạt |
| 9 | F2 chatbot | Room card trong chat có "Đặt ngay" dẫn thẳng tới P09; chuyển lễ tân khi AI không trả lời được. | Giữ nguyên. | Đạt |
| 10 | Toàn luồng | Vùng chạm mobile ≥ 44 px, tương phản chữ đạt WCAG 4,5:1, đã kiểm tra trên code ở 375 px. | Kiểm tra lại trên điện thoại thật. | Đạt |
| 11 | Số liệu | Mobile, tablet và P10 hết giờ đã khớp **5.071.500 ₫** (4.410.000 + phí 220.500 + VAT 441.000). P10 desktop còn dòng "VAT 8%" 370.440 ₫ (tổng 5.000.940 ₫); một số component gốc còn 4.983.300 ₫; đặc tả ghi 4.840.000 ₫. | Sửa các chỗ còn lại trong Figma và đặc tả về 5.071.500 ₫ (hoặc 5.093.550 ₫ nếu nhóm chốt VAT tính cả phí dịch vụ). | Mở |

Tổng kết: 6 đạt · 4 đề xuất · 1 vấn đề mở. Soát Figma ngày 10/12/2026.

## Kịch bản thử với người dùng (gợi ý)

1. "Bạn cần 1 phòng cho 2 người, 2 đêm cuối tuần tới, muốn có ban công hướng sông. Hãy đặt phòng." Đo: thời gian, số lần quay lại, có hiểu tổng tiền không.
2. "Bạn muốn trả phòng lúc 16:00. Hãy thêm yêu cầu này." Đo: có tìm thấy dịch vụ trả phòng muộn và hiểu cách tính phí không.
3. "Hỏi trợ lý AI phòng nào hợp gia đình 4 người rồi đặt luôn." Đo: có hoàn tất qua Room card không.
