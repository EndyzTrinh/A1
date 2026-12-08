-- Dữ liệu cho môi trường dev/test/demo.
-- MB01-82 (cập nhật 08/12/2026 theo quyết định của PM Trịnh Hữu Nam):
-- Khách sạn: Mộc Lam Boutique Hotel. 10 hạng phòng, 50 phòng thực tế, tầng 2 – 8.
-- Giá cơ bản (mùa Thấp điểm, gói Linh hoạt) bình quân theo số phòng ≈ 2.508.000 đ/đêm; cuối tuần +15%,
-- khớp giả định GĐ4 của báo cáo (50 phòng × 2.500.000 đ/đêm).
-- Toàn bộ số liệu là GIẢ ĐỊNH của nhóm (gđ), PO/BA Nguyễn Tài Vinh duyệt.

-- Vai trò (BR05)
INSERT INTO roles (code, name, is_staff) VALUES
  ('guest',        'Khách',          FALSE),
  ('receptionist', 'Lễ tân',         TRUE),
  ('admin',        'Quản trị viên',  TRUE);

-- Quyền theo màn hình quản trị A02–A10 và chức năng của Khách
INSERT INTO permissions (code, name, module, sort_order) VALUES
  ('profile.manage',     'Xem, sửa hồ sơ cá nhân',                  'Tài khoản',  10),
  ('bookings.own',       'Xem và hủy đơn của mình',                 'Tài khoản',  20),
  ('favorites.manage',   'Danh sách yêu thích',                     'Tài khoản',  30),
  ('dashboard.view',     'Dashboard rút gọn (A02)',                 'Quản trị',   40),
  ('reports.view',       'Báo cáo doanh thu, lấp đầy đầy đủ (A02)', 'Quản trị',   50),
  ('bookings.manage',    'Quản lý đơn đặt phòng (A03)',             'Quản trị',   60),
  ('calendar.manage',    'Lịch phòng, khóa bảo trì (A04)',          'Quản trị',   70),
  ('inbox.manage',       'Hộp thư lễ tân (A05)',                    'Quản trị',   80),
  ('rooms.manage',       'Hạng phòng và phòng (A06)',               'Quản trị',   90),
  ('rates.manage',       'Bảng giá, gói giá, add-ons (A07)',        'Quản trị',  100),
  ('promotions.manage',  'Mã ưu đãi (A08)',                         'Quản trị',  110),
  ('knowledge.manage',   'Tri thức AI, nhật ký AI (A09)',           'Quản trị',  120),
  ('users.manage',       'Người dùng và phân quyền (A10)',          'Quản trị',  130),
  ('permissions.view',   'Xem ma trận quyền (A10)',                 'Quản trị',  140);

-- Ma trận quyền: Lễ tân thấy Dashboard rút gọn, Đơn, Lịch phòng, Hộp thư (BR05)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON
  (r.code = 'guest'        AND p.code IN ('profile.manage', 'bookings.own', 'favorites.manage')) OR
  (r.code = 'receptionist' AND p.code IN ('profile.manage', 'dashboard.view', 'bookings.manage',
                                          'calendar.manage', 'inbox.manage', 'permissions.view')) OR
  (r.code = 'admin'        AND p.code NOT IN ('bookings.own', 'favorites.manage'));

-- 12 tiện nghi (Figma P04)
INSERT INTO amenities (code, name_vi, name_en, icon, sort_order) VALUES
  ('wifi',            'Wi-Fi miễn phí',                 'Free Wi-Fi',                 'wifi',        1),
  ('dieu-hoa',        'Điều hòa',                       'Air conditioning',           'snowflake',   2),
  ('tv',              'TV LED 40" truyền hình cáp',     '40" LED TV with cable',      'tv',          3),
  ('minibar',         'Minibar',                        'Minibar',                    'wine',        4),
  ('may-pha-ca-phe',  'Ấm đun, trà và cà phê miễn phí', 'Kettle, free tea & coffee',  'coffee',      5),
  ('ket-sat',         'Két sắt vừa laptop',             'Laptop-size safe',           'lock',        6),
  ('ao-choang',       'Áo choàng tắm, dép đi trong phòng', 'Bathrobes and slippers',  'shirt',       7),
  ('may-say-toc',     'Máy sấy tóc',                    'Hair dryer',                 'wind',        8),
  ('ban-lam-viec',    'Bàn làm việc',                   'Work desk',                  'desk',        9),
  ('voi-sen-mua',     'Bồn tắm sục và vòi sen riêng',   'Jetted tub and separate shower', 'shower', 10),
  ('do-ve-sinh-huu-co','Đồ vệ sinh cao cấp',            'Designer toiletries',        'leaf',       11),
  ('rem-can-sang',    'Rèm cản sáng, phòng cách âm',    'Blackout drapes, soundproofed', 'moon',    12);

-- 10 hạng phòng. Cột: diện tích, giường, người lớn, trẻ em, hướng nhìn, ban công, bồn tắm, giá/đêm (gđ)
INSERT INTO room_types (slug, name_vi, name_en, short_description, area_m2, bed_type, max_adults, max_children,
                        view_type, has_balcony, bathtub_type, base_price, weekend_surcharge_pct, images, popularity, sort_order)
VALUES
  ('dong-khoi-balcony-double', 'Phòng Đôi Ban Công Đồng Khởi', 'Dong Khoi Balcony Double Room',
   'Giường Queen, ban công nhìn xuống phố Đồng Khởi, bồn tắm sục và vòi sen riêng.',
   40, 'queen', 2, 1, 'pho', TRUE, 'trong-nha', 1800000, 15,               -- hướng phố: gđ
   '["/images/rooms/dong-khoi-balcony-double-01.jpg"]', 80, 1),
  ('dong-khoi-balcony-twin', 'Phòng Hai Giường Ban Công Đồng Khởi', 'Dong Khoi Balcony Twin Room',
   'Hai giường đơn, ban công hướng phố Đồng Khởi, hợp với bạn bè hoặc đồng nghiệp.',
   40, 'twin', 2, 1, 'pho', TRUE, 'trong-nha', 1900000, 15,               -- hướng phố: gđ
   '["/images/rooms/dong-khoi-balcony-twin-01.jpg"]', 60, 2),
  ('saigon-balcony-double', 'Phòng Đôi Ban Công Sài Gòn', 'Saigon Balcony Double Room',
   'Giường Queen, ban công phủ cây xanh hướng về sông Sài Gòn.',
   40, 'queen', 2, 1, 'song', TRUE, 'trong-nha', 2100000, 15,             -- view sông: gđ
   '["/images/rooms/saigon-balcony-double-01.jpg"]', 85, 3),
  ('saigon-balcony-twin', 'Phòng Hai Giường Ban Công Sài Gòn', 'Saigon Balcony Twin Room',
   'Hai giường đơn, ban công hướng sông Sài Gòn, bồn tắm sục.',
   40, 'twin', 2, 1, 'song', TRUE, 'trong-nha', 2200000, 15,              -- view sông: gđ
   '["/images/rooms/saigon-balcony-twin-01.jpg"]', 55, 4),
  ('verdant-calm-balcony-double', 'Phòng Đôi Ban Công Verdant Calm', 'Verdant Calm Balcony Double Room',
   'Giường King, ban công ngập cây xanh nhìn ra thành phố, dành riêng cho 2 người.',
   42, 'king', 2, 0, 'pho', TRUE, 'trong-nha', 2300000, 15,
   '["/images/rooms/verdant-calm-balcony-double-01.jpg"]', 70, 5),
  ('serene-corner-balcony-double', 'Phòng Đôi Góc Ban Công Serene', 'Serene Corner Balcony Double Room',
   'Phòng góc hai mặt kính, giường King, ban công nhìn toàn cảnh thành phố.',
   46, 'king', 2, 1, 'pho', TRUE, 'trong-nha', 2600000, 15,
   '["/images/rooms/serene-corner-balcony-double-01.jpg"]', 75, 6),
  ('serene-corner-balcony-twin', 'Phòng Hai Giường Góc Ban Công Serene', 'Serene Corner Balcony Twin Room',
   'Phòng góc rộng với hai giường đơn và ban công nhìn thành phố.',
   46, 'twin', 2, 1, 'pho', TRUE, 'trong-nha', 2700000, 15,
   '["/images/rooms/serene-corner-balcony-twin-01.jpg"]', 45, 7),
  ('saigon-signature-balcony', 'Phòng Saigon Signature Ban Công', 'Saigon Signature Balcony',
   'Hạng phòng đặc trưng 50 m², giường King, ban công lớn và góc làm việc riêng.',
   50, 'king', 2, 1, 'pho', TRUE, 'trong-nha', 3100000, 15,
   '["/images/rooms/saigon-signature-balcony-01.jpg"]', 65, 8),
  ('family-two-double', 'Phòng Gia Đình Hai Giường Đôi', 'Double Room with Two Double Beds',
   'Hai giường đôi cho gia đình hoặc nhóm 4 người, cửa sổ nhìn vào sân trong.',
   48, 'queen', 4, 0, 'noi-khu', FALSE, 'trong-nha', 3300000, 15,         -- diện tích, hướng, ban công: gđ
   '["/images/rooms/family-two-double-01.jpg"]', 40, 9),
  ('moc-lam-suite', 'Mộc Lam Suite Ban Công', 'Moc Lam Suite with Balcony',
   'Suite 70 m² có phòng khách riêng, giường King và ban công nhìn thành phố.',
   70, 'king', 2, 1, 'pho', TRUE, 'trong-nha', 5000000, 15,
   '["/images/rooms/moc-lam-suite-01.jpg"]', 50, 10);

-- Tiện nghi theo hạng phòng: 11 tiện nghi chung cho mọi phòng;
-- bàn làm việc chỉ gán cho Signature và Suite (gđ)
INSERT INTO room_type_amenities (room_type_id, amenity_id)
SELECT rt.id, a.id FROM room_types rt JOIN amenities a ON
  a.code <> 'ban-lam-viec'
  OR rt.slug IN ('saigon-signature-balcony', 'moc-lam-suite');

-- Phòng vật lý: 50 phòng, tầng 2 – 8, mỗi tầng tối đa 8 phòng; phân bổ theo hạng là gđ
INSERT INTO rooms (room_type_id, room_number, floor)
SELECT rt.id, v.room_number, v.floor FROM (VALUES
  ('dong-khoi-balcony-double', '201', 2), ('dong-khoi-balcony-double', '202', 2), ('dong-khoi-balcony-double', '203', 2), ('dong-khoi-balcony-double', '204', 2), ('dong-khoi-balcony-double', '205', 2), ('dong-khoi-balcony-double', '206', 2), ('dong-khoi-balcony-double', '207', 2),
  ('dong-khoi-balcony-twin', '208', 2), ('dong-khoi-balcony-twin', '301', 3), ('dong-khoi-balcony-twin', '302', 3), ('dong-khoi-balcony-twin', '303', 3), ('dong-khoi-balcony-twin', '304', 3), ('dong-khoi-balcony-twin', '305', 3),
  ('saigon-balcony-double', '306', 3), ('saigon-balcony-double', '307', 3), ('saigon-balcony-double', '308', 3), ('saigon-balcony-double', '401', 4), ('saigon-balcony-double', '402', 4), ('saigon-balcony-double', '403', 4), ('saigon-balcony-double', '404', 4),
  ('saigon-balcony-twin', '405', 4), ('saigon-balcony-twin', '406', 4), ('saigon-balcony-twin', '407', 4), ('saigon-balcony-twin', '408', 4), ('saigon-balcony-twin', '501', 5),
  ('verdant-calm-balcony-double', '502', 5), ('verdant-calm-balcony-double', '503', 5), ('verdant-calm-balcony-double', '504', 5), ('verdant-calm-balcony-double', '505', 5), ('verdant-calm-balcony-double', '506', 5),
  ('serene-corner-balcony-double', '507', 5), ('serene-corner-balcony-double', '508', 5), ('serene-corner-balcony-double', '601', 6), ('serene-corner-balcony-double', '602', 6), ('serene-corner-balcony-double', '603', 6),
  ('serene-corner-balcony-twin', '604', 6), ('serene-corner-balcony-twin', '605', 6), ('serene-corner-balcony-twin', '606', 6), ('serene-corner-balcony-twin', '607', 6),
  ('saigon-signature-balcony', '608', 6), ('saigon-signature-balcony', '701', 7), ('saigon-signature-balcony', '702', 7), ('saigon-signature-balcony', '703', 7), ('saigon-signature-balcony', '704', 7),
  ('family-two-double', '705', 7), ('family-two-double', '706', 7), ('family-two-double', '707', 7),
  ('moc-lam-suite', '708', 7), ('moc-lam-suite', '801', 8), ('moc-lam-suite', '802', 8)
) AS v(slug, room_number, floor) JOIN room_types rt ON rt.slug = v.slug;

-- ===== Bảng giá theo mùa, gói giá, dịch vụ thêm (SRS 1.1, PM và PO/BA duyệt 08/12/2026) =====
-- Phụ thu cuối tuần 15% (đêm thứ Sáu, thứ Bảy) đã đặt ở room_types.weekend_surcharge_pct.

-- 3 mùa giá (BR11)
INSERT INTO seasons (code, name_vi, adjust_pct, color) VALUES
  ('low',     'Thấp điểm', 0,  '#A7B8A8'),
  ('high',    'Cao điểm',  20, '#B08D57'),
  ('holiday', 'Lễ Tết',    40, '#A44A3F');

-- Lịch mùa vụ 12/2026 – 12/2027 (BR30): liền mạch, không chồng lấn
INSERT INTO season_periods (season_id, start_date, end_date, note)
SELECT s.id, v.start_date::date, v.end_date::date, v.note FROM (VALUES
  ('high',    '2026-12-01', '2026-12-23', 'Mùa khô, khách quốc tế cuối năm'),
  ('holiday', '2026-12-24', '2027-01-01', 'Giáng sinh – Tết Dương lịch'),
  ('high',    '2027-01-02', '2027-02-02', 'Mùa khô'),
  ('holiday', '2027-02-03', '2027-02-14', 'Tết Nguyên đán Đinh Mùi (mùng 1 = 06/02/2027)'),
  ('high',    '2027-02-15', '2027-03-31', 'Mùa khô'),
  ('low',     '2027-04-01', '2027-04-28', 'Chuyển mùa'),
  ('holiday', '2027-04-29', '2027-05-03', '30/4 – 1/5'),
  ('low',     '2027-05-04', '2027-08-28', 'Mùa mưa'),
  ('holiday', '2027-08-29', '2027-09-02', 'Quốc khánh 2/9'),
  ('low',     '2027-09-03', '2027-10-31', 'Mùa mưa'),
  ('high',    '2027-11-01', '2027-12-23', 'Bắt đầu mùa khô'),
  ('holiday', '2027-12-24', '2027-12-31', 'Giáng sinh – cuối năm')
) AS v(code, start_date, end_date, note) JOIN seasons s ON s.code = v.code;

-- 3 gói giá (BR12, BR15, BR18): áp dụng cho mọi hạng phòng
INSERT INTO rate_plans (code, name_vi, name_en, description, adjust_type, adjust_value, refundable, free_cancel_hours,
                        includes_breakfast, allow_pay_at_hotel, sort_order) VALUES
  ('flexible',       'Linh hoạt – chỉ phòng',    'Flexible – room only',
   'Hủy miễn phí trước 48 giờ; được thanh toán tại khách sạn.', 'amount', 0, TRUE, 48, FALSE, TRUE, 1),
  ('breakfast',      'Kèm ăn sáng cho 2 người', 'Breakfast for 2',
   'Ăn sáng tại Bếp Mộc cho 2 người; hủy như gói Linh hoạt.', 'amount', 360000, TRUE, 48, TRUE, FALSE, 2),
  ('non_refundable', 'Ưu đãi không hoàn hủy',   'Non-refundable saver',
   'Giảm 15%, không hoàn tiền khi hủy; không áp dụng mã ưu đãi.', 'percent', -15, FALSE, NULL, FALSE, FALSE, 3);

INSERT INTO rate_plan_room_types (rate_plan_id, room_type_id)
SELECT p.id, rt.id FROM rate_plans p CROSS JOIN room_types rt;

-- 6 dịch vụ thêm (FR06.04, BR20)
INSERT INTO addons (code, name_vi, name_en, description, price, unit, max_quantity, limit_scope,
                    price_on_request, requires_confirmation, sort_order) VALUES
  ('airport_pickup',  'Đón sân bay',        'Airport pickup',       'Xe 4 chỗ từ sân bay Tân Sơn Nhất.',                 450000, 'per_unit',         2, 'per_booking', FALSE, FALSE, 1),
  ('extra_breakfast', 'Ăn sáng thêm',       'Extra breakfast',      'Suất ăn sáng tại Bếp Mộc.',                         180000, 'per_person_night', 4, 'per_room',    FALSE, FALSE, 2),
  ('spa_60',          'Spa 60 phút',        'Spa 60 minutes',       'Liệu trình massage 60 phút tại Lam Spa.',           650000, 'per_unit',         4, 'per_booking', FALSE, FALSE, 3),
  ('decoration',      'Trang trí kỷ niệm',  'Celebration decor',    'Trang trí phòng sinh nhật, kỷ niệm.',               500000, 'per_booking',      1, 'per_booking', FALSE, FALSE, 4),
  ('early_checkin',   'Nhận phòng sớm',     'Early check-in',       '11:00 – 14:00 miễn phí nếu có phòng; trước 11:00 thu 50% giá đêm.', 0, 'per_booking', 1, 'per_booking', TRUE, TRUE, 5),
  ('late_checkout',   'Trả phòng muộn',     'Late check-out',       'Đến 14:00 miễn phí nếu có phòng; 14:00 – 18:00 thu 50% giá đêm; sau 18:00 tính 1 đêm.', 0, 'per_booking', 1, 'per_booking', TRUE, TRUE, 6);

-- Tham số nghiệp vụ (SRS 1.1)
INSERT INTO settings (key, value) VALUES
  ('VAT_PCT',                     '10'),   -- BR13: 10% từ 01/01/2027; đổi về 8 nếu Nhà nước gia hạn giảm thuế
  ('SERVICE_FEE_PCT',             '5'),
  ('CHECKIN_TIME',                '"14:00"'),
  ('CHECKOUT_TIME',               '"12:00"'),
  ('HOLD_MINUTES',                '10'),
  ('FREE_CANCEL_HOURS',           '48'),
  ('MAX_NIGHTS',                  '30'),
  ('MAX_ADVANCE_DAYS',            '365'),
  ('MAX_ROOMS_PER_BOOKING',       '3'),
  ('NO_SHOW_MARK_TIME',           '"12:00"'),  -- BR21: job tự đánh dấu 12:00 ngày hôm sau ngày nhận
  ('CHAT_SUPPORT_HOURS',          '{"from": "07:00", "to": "23:00"}'),
  ('CONVERSATION_RETENTION_DAYS', '90');
