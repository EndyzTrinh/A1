-- Mã ưu đãi theo "Quy tắc chương trình khuyến mãi" MB01-112 v1.0 (PO/BA và PM duyệt 12/12/2026).
-- WELCOMEBACK (khách quay lại) chưa nạp: hiệu lực 6 tháng tính từ ngày gửi email khảo sát cho từng khách,
-- nên phải tạo cùng tính năng gửi email (FR10.02).
INSERT INTO promotions (code, title_vi, title_en, description, is_public, discount_type, discount_value, gift_description,
                        max_discount, min_order_amount, min_nights, room_type_ids, excluded_rate_plan_ids,
                        stay_season_codes, excluded_season_codes, starts_at, ends_at, usage_limit, per_user_limit)
SELECT v.code, v.title_vi, v.title_en, v.description, TRUE, v.discount_type, v.discount_value, v.gift_description,
       v.max_discount, v.min_order_amount, v.min_nights,
       CASE WHEN v.no_twin THEN (SELECT array_agg(id ORDER BY id) FROM room_types WHERE bed_type <> 'twin') END,
       (SELECT array_agg(id) FROM rate_plans WHERE code = 'non_refundable'),
       v.stay_seasons::varchar[], v.excluded_seasons::varchar[],
       (v.starts_on || ' 00:00:00+07')::timestamptz, (v.ends_on || ' 23:59:59.999+07')::timestamptz, v.usage_limit, v.per_user_limit
FROM (VALUES
  ('DIRECT10', 'Ưu đãi đặt trực tiếp', 'Direct booking offer', 'Giảm 10% tiền phòng, tối đa 2.000.000 đ mỗi đơn. Không áp dụng gói Không hoàn hủy.',
   'percent', 10, NULL, 2000000, NULL::int, NULL::int, FALSE, NULL, NULL, '2026-12-01', '2027-03-31', 100, 2),
  ('STAY3', 'Ở dài – tặng 1 đêm', 'Stay 3, one night free', 'Miễn phí đêm có giá thấp nhất khi ở từ 3 đêm. Không áp dụng gói Không hoàn hủy và ngày Lễ Tết.',
   'free_night', NULL, NULL, NULL, NULL, 3, FALSE, NULL, '{holiday}', '2026-12-01', '2027-12-31', 50, 1),
  ('LOVE', 'Kỷ niệm cho cặp đôi', 'Couple celebration', 'Tặng trang trí phòng kỷ niệm và bánh ngọt khi ở từ 2 đêm. Chỉ áp dụng phòng giường King/Queen.',
   'gift', NULL, 'Trang trí phòng kỷ niệm và bánh ngọt (trị giá 500.000 đ)', NULL, NULL, 2, TRUE, NULL, NULL, '2027-01-01', '2027-12-31', 30, 1),
  ('LOWSEASON300', 'Mùa thấp điểm', 'Low season offer', 'Giảm 300.000 đ cho đơn từ 3.000.000 đ, lưu trú trong mùa Thấp điểm.',
   'amount', 300000, NULL, NULL, 3000000, NULL, FALSE, '{low}', NULL, '2027-04-01', '2027-10-31', 200, 2)
) AS v(code, title_vi, title_en, description, discount_type, discount_value, gift_description, max_discount, min_order_amount,
       min_nights, no_twin, stay_seasons, excluded_seasons, starts_on, ends_on, usage_limit, per_user_limit);
