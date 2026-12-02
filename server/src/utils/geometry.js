// Vài phép tính hình học nhỏ cho bản đồ. Tọa độ theo GeoJSON: [kinh độ, vĩ độ].

// Điểm có nằm trong 1 vòng (ring) không: tia ngang từ điểm cắt cạnh vòng số lẻ lần là nằm trong
function isInRing(point, ring) {
  const x = point[0];
  const y = point[1];
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i = i + 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const crosses = yi > y !== yj > y;
    if (crosses && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// Polygon = [vòng ngoài, lỗ 1, lỗ 2...]: nằm trong vòng ngoài và không nằm trong lỗ nào
function isInPolygon(point, polygon) {
  if (!isInRing(point, polygon[0])) {
    return false;
  }
  for (let i = 1; i < polygon.length; i++) {
    if (isInRing(point, polygon[i])) {
      return false;
    }
  }
  return true;
}

// geometry là GeoJSON Polygon hoặc MultiPolygon
export function isPointInArea(point, geometry) {
  if (geometry.type === "Polygon") {
    return isInPolygon(point, geometry.coordinates);
  }
  if (geometry.type === "MultiPolygon") {
    for (const polygon of geometry.coordinates) {
      if (isInPolygon(point, polygon)) {
        return true;
      }
    }
  }
  return false;
}

// ~100 m tính theo độ (1 độ ≈ 111 km ở gần xích đạo)
const EDGE_TOLERANCE = 0.0009;

// Khoảng cách (theo độ) từ điểm tới đoạn thẳng a-b
function distanceToSegment(point, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  let t = 0;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared > 0) {
    t = ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSquared;
    t = Math.max(0, Math.min(1, t));
  }
  const x = a[0] + t * dx - point[0];
  const y = a[1] + t * dy - point[1];
  return Math.sqrt(x * x + y * y);
}

// Khoảng cách ngắn nhất từ điểm tới đường viền của khu vực (Polygon / MultiPolygon)
function distanceToAreaEdge(point, geometry) {
  let polygons = [];
  if (geometry.type === "Polygon") {
    polygons = [geometry.coordinates];
  } else if (geometry.type === "MultiPolygon") {
    polygons = geometry.coordinates;
  }
  let best = Infinity;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        best = Math.min(best, distanceToSegment(point, ring[i - 1], ring[i]));
      }
    }
  }
  return best;
}

// Chọn 1 điểm NẰM TRÊN ĐƯỜNG và nằm trong khu vực, ở khoảng giữa đoạn đường thuộc khu vực đó.
//   lines: các đoạn đường (MultiLineString.coordinates), area: GeoJSON của khu vực
// Trả về [kinh độ, vĩ độ] hoặc null nếu đường không đi qua khu vực.
export function pickPointOnStreetInArea(lines, area) {
  const inside = [];
  for (const line of lines) {
    for (const point of line) {
      if (isPointInArea(point, area)) {
        inside.push(point);
      }
    }
  }
  // Đường chạy dọc ranh giới (vd đoạn làm ranh giới 2 quận): điểm nằm đúng trên ranh giới
  // có thể bị tính là "ngoài". Khi đó nhận thêm các điểm cách ranh giới dưới ~100 m.
  if (inside.length === 0) {
    for (const line of lines) {
      for (const point of line) {
        if (distanceToAreaEdge(point, area) < EDGE_TOLERANCE) {
          inside.push(point);
        }
      }
    }
  }
  if (inside.length === 0) {
    return null;
  }

  // Tâm của các điểm bên trong, rồi lấy điểm thật của đường gần tâm nhất
  // (tâm có thể rơi ra ngoài đường nếu đường cong, nên không dùng thẳng tâm)
  let sumX = 0;
  let sumY = 0;
  for (const point of inside) {
    sumX = sumX + point[0];
    sumY = sumY + point[1];
  }
  const centerX = sumX / inside.length;
  const centerY = sumY / inside.length;

  let best = inside[0];
  let bestDistance = Infinity;
  for (const point of inside) {
    const dx = point[0] - centerX;
    const dy = point[1] - centerY;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = point;
    }
  }
  return [best[0], best[1]];
}

// Nối các khoảng hở ngắn giữa các đoạn của cùng 1 đường (OpenStreetMap hay thiếu tên ở đoạn ngắn
// chỗ ngã tư nên tìm theo tên không ra → đường bị gãy khi vẽ).
// Với mỗi đầu mút của 1 đoạn: tìm điểm gần nhất thuộc đoạn khác, cách dưới maxGap và nằm đúng hướng
// đi tiếp của đường (lệch không quá 20°), rồi thêm 1 đoạn thẳng nối 2 điểm.
// Kiểm tra hướng để không nối chéo giữa 2 làn của đường 2 chiều tách nhau.
//   lines: mảng các đoạn [[kinh độ, vĩ độ], ...]. Trả về mảng mới (đã thêm các đoạn nối).
export function bridgeStreetGaps(lines, maxGap) {
  const minCos = Math.cos((20 * Math.PI) / 180);
  const result = lines.slice();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length < 2) {
      continue;
    }
    // 2 đầu mút, mỗi đầu kèm điểm ngay trước nó để biết hướng đi ra
    const ends = [
      { point: line[0], before: line[1] },
      { point: line[line.length - 1], before: line[line.length - 2] },
    ];

    for (const end of ends) {
      const dirX = end.point[0] - end.before[0];
      const dirY = end.point[1] - end.before[1];
      const dirLength = Math.sqrt(dirX * dirX + dirY * dirY);
      if (dirLength === 0) {
        continue;
      }

      let best = null;
      let bestDistance = maxGap;
      let touching = false;
      for (let j = 0; j < lines.length; j++) {
        if (j === i) {
          continue;
        }
        for (const point of lines[j]) {
          const dx = point[0] - end.point[0];
          const dy = point[1] - end.point[1];
          const distance = Math.sqrt(dx * dx + dy * dy);
          // Đã chạm đoạn khác (dưới ~5 m) thì không cần nối
          if (distance < 0.00005) {
            touching = true;
            break;
          }
          const cos = (dx * dirX + dy * dirY) / (distance * dirLength);
          if (distance < bestDistance && cos > minCos) {
            bestDistance = distance;
            best = point;
          }
        }
        if (touching) {
          break;
        }
      }

      if (!touching && best !== null) {
        result.push([end.point, best]);
      }
    }
  }
  return result;
}

// Giữ các đoạn của 1 tuyến đường NỐI LIỀN với khu vực đang xét.
// Bắt đầu từ các đoạn có điểm nằm trong seedBox ([nam, bắc, tây, đông]), rồi lan dần sang đoạn
// có đầu mút cách đoạn đã giữ dưới maxGap. Đường trùng tên ở nơi khác (vd Cách Mạng Tháng Tám
// ở Lái Thiêu) không nối liền với đường ở trung tâm nên tự bị loại.
export function keepConnectedLines(lines, seedBox, maxGap) {
  const kept = [];
  const remaining = [];
  for (const line of lines) {
    let inBox = false;
    for (const point of line) {
      const insideLat = point[1] >= seedBox[0] && point[1] <= seedBox[1];
      const insideLng = point[0] >= seedBox[2] && point[0] <= seedBox[3];
      if (insideLat && insideLng) {
        inBox = true;
        break;
      }
    }
    if (inBox) {
      kept.push(line);
    } else {
      remaining.push(line);
    }
  }

  // Lan dần: mỗi vòng thêm các đoạn chạm vào đoạn đã giữ, tới khi không thêm được nữa
  let added = true;
  while (added && remaining.length > 0) {
    added = false;
    for (let i = remaining.length - 1; i >= 0; i--) {
      const line = remaining[i];
      const ends = [line[0], line[line.length - 1]];
      let touches = false;
      for (const end of ends) {
        for (const keptLine of kept) {
          for (const point of keptLine) {
            const dx = point[0] - end[0];
            const dy = point[1] - end[1];
            if (Math.sqrt(dx * dx + dy * dy) <= maxGap) {
              touches = true;
              break;
            }
          }
          if (touches) {
            break;
          }
        }
        if (touches) {
          break;
        }
      }
      if (touches) {
        kept.push(line);
        remaining.splice(i, 1);
        added = true;
      }
    }
  }
  return kept;
}
