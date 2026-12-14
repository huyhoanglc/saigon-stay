import { test } from "node:test";
import assert from "node:assert/strict";
import { getPublicGroupKey } from "../src/utils/roomGroup.js";

function room(data) {
  return { _id: data.code, building: "toa1", layout: "studio", price: 10500000, images: [], ...data };
}

test("căn giống hệt (cùng tòa, loại, giá, nhóm ảnh) gộp 1 thẻ; khác giá hoặc khác tòa thì tách", () => {
  const a = room({ code: "101", imageRef: "101,201,301" });
  const b = room({ code: "201", imageRef: "101, 201, 301" });
  assert.equal(getPublicGroupKey(a), getPublicGroupKey(b));

  const otherPrice = room({ code: "301", imageRef: "101,201,301", price: 11000000 });
  assert.notEqual(getPublicGroupKey(a), getPublicGroupKey(otherPrice));

  const otherBuilding = room({ code: "101", imageRef: "101,201,301", building: "toa2" });
  assert.notEqual(getPublicGroupKey(a), getPublicGroupKey(otherBuilding));
});

test("không có imageRef nhóm: cùng bộ ảnh thì gộp, không có ảnh thì đứng riêng", () => {
  const a = room({ code: "601", imageRef: "601", images: ["x.jpg", "y.jpg"] });
  const b = room({ code: "701", images: ["x.jpg", "y.jpg"] });
  assert.equal(getPublicGroupKey(a), getPublicGroupKey(b));

  const noImage1 = room({ code: "801" });
  const noImage2 = room({ code: "901" });
  assert.notEqual(getPublicGroupKey(noImage1), getPublicGroupKey(noImage2));
});
