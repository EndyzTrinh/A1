-- Dữ liệu mẫu cho môi trường dev/test. Hạng phòng lấy theo tài liệu Figma
-- (6 hạng phòng mẫu, thương hiệu tạm "Mộc Lam Boutique Hotel"); giá, số phòng,
-- hướng nhìn là GIẢ ĐỊNH, thay bằng dữ liệu thật ở MB01-82.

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

-- 12 tiện nghi theo Figma P04
INSERT INTO amenities (code, name_vi, name_en, icon, sort_order) VALUES
  ('wifi',            'Wi-Fi tốc độ cao',      'High-speed Wi-Fi',     'wifi',        1),
  ('dieu-hoa',        'Điều hòa',              'Air conditioning',     'snowflake',   2),
  ('tv',              'TV 50"',                '50" TV',               'tv',          3),
  ('minibar',         'Minibar',               'Minibar',              'wine',        4),
  ('may-pha-ca-phe',  'Máy pha cà phê',        'Coffee machine',       'coffee',      5),
  ('ket-sat',         'Két sắt',               'In-room safe',         'lock',        6),
  ('ao-choang',       'Áo choàng tắm',         'Bathrobe',             'shirt',       7),
  ('may-say-toc',     'Máy sấy tóc',           'Hair dryer',           'wind',        8),
  ('ban-lam-viec',    'Bàn làm việc',          'Work desk',            'desk',        9),
  ('voi-sen-mua',     'Vòi sen mưa',           'Rain shower',          'shower',     10),
  ('do-ve-sinh-huu-co','Đồ vệ sinh hữu cơ',    'Organic toiletries',   'leaf',       11),
  ('rem-can-sang',    'Rèm cản sáng',          'Blackout curtains',    'moon',       12);

INSERT INTO room_types (slug, name_vi, name_en, short_description, area_m2, bed_type, max_adults, max_children,
                        view_type, has_balcony, bathtub_type, base_price, weekend_surcharge_pct, images, popularity, sort_order)
VALUES
  ('studio-gach-bong', 'Studio Gạch Bông', 'Patterned Tile Studio',
   'Căn studio ấm cúng lát gạch bông thủ công, nhìn ra giếng trời nội khu.',
   22, 'queen', 2, 0, 'noi-khu', FALSE, NULL, 1600000, 10,
   '["/images/rooms/studio-gach-bong-01.jpg"]', 40, 1),
  ('deluxe-lantern', 'Deluxe Lantern', 'Deluxe Lantern',
   'Đèn lồng Hội An, sàn gỗ và gạch bông thủ công, cửa sổ hướng phố.',
   28, 'king', 2, 1, 'pho', FALSE, NULL, 2200000, 10,
   '["/images/rooms/deluxe-lantern-01.jpg"]', 90, 2),
  ('deluxe-balcony', 'Deluxe Balcony', 'Deluxe Balcony',
   'Ban công riêng với ghế mây, đón nắng sớm trên phố Đồng Khởi.',
   30, 'king', 2, 1, 'pho', TRUE, NULL, 2600000, 10,
   '["/images/rooms/deluxe-balcony-01.jpg"]', 75, 3),
  ('premier-city-view', 'Premier City View', 'Premier City View',
   'Hai giường đơn, cửa kính lớn nhìn toàn cảnh thành phố, bồn tắm trong phòng.',
   32, 'twin', 2, 1, 'pho', FALSE, 'trong-nha', 3100000, 10,
   '["/images/rooms/premier-city-view-01.jpg"]', 60, 4),
  ('junior-suite-indochine', 'Junior Suite Indochine', 'Junior Suite Indochine',
   'Phòng khách riêng phong cách Đông Dương, ban công nhìn sông Sài Gòn.',
   40, 'king', 3, 1, 'song', TRUE, 'trong-nha', 4200000, 10,
   '["/images/rooms/junior-suite-indochine-01.jpg"]', 55, 5),
  ('moc-lam-suite', 'Mộc Lam Suite', 'Moc Lam Suite',
   'Suite tầng thượng với bồn tắm lộ thiên ngoài ban công, nhìn thẳng ra sông.',
   55, 'king', 3, 2, 'song', TRUE, 'lo-thien', 5800000, 10,
   '["/images/rooms/moc-lam-suite-01.jpg"]', 50, 6);

-- Tiện nghi theo hạng phòng: 4 tiện nghi cơ bản cho mọi hạng, hạng cao có thêm
INSERT INTO room_type_amenities (room_type_id, amenity_id)
SELECT rt.id, a.id FROM room_types rt JOIN amenities a ON
  a.code IN ('wifi', 'dieu-hoa', 'tv', 'voi-sen-mua', 'do-ve-sinh-huu-co', 'rem-can-sang')
  OR (rt.slug <> 'studio-gach-bong' AND a.code IN ('minibar', 'ket-sat', 'may-say-toc'))
  OR (rt.slug IN ('premier-city-view', 'junior-suite-indochine', 'moc-lam-suite')
      AND a.code IN ('may-pha-ca-phe', 'ao-choang', 'ban-lam-viec'))
  OR (rt.slug = 'deluxe-balcony' AND a.code = 'may-pha-ca-phe');

-- Phòng vật lý (số phòng giả định)
INSERT INTO rooms (room_type_id, room_number, floor)
SELECT rt.id, v.room_number, v.floor FROM (VALUES
  ('studio-gach-bong', '201', 2), ('studio-gach-bong', '202', 2), ('studio-gach-bong', '203', 2), ('studio-gach-bong', '204', 2),
  ('deluxe-lantern', '301', 3), ('deluxe-lantern', '302', 3), ('deluxe-lantern', '303', 3), ('deluxe-lantern', '304', 3), ('deluxe-lantern', '305', 3),
  ('deluxe-balcony', '401', 4), ('deluxe-balcony', '402', 4), ('deluxe-balcony', '403', 4), ('deluxe-balcony', '404', 4),
  ('premier-city-view', '501', 5), ('premier-city-view', '502', 5), ('premier-city-view', '503', 5), ('premier-city-view', '504', 5),
  ('junior-suite-indochine', '601', 6), ('junior-suite-indochine', '602', 6), ('junior-suite-indochine', '603', 6),
  ('moc-lam-suite', '701', 7), ('moc-lam-suite', '702', 7)
) AS v(slug, room_number, floor) JOIN room_types rt ON rt.slug = v.slug;
