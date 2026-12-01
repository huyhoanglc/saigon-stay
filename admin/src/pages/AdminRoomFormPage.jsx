import { useState } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAdminItem } from "../hooks/useAdminItem";
import { useAdminBuildings } from "../hooks/useAdminBuildings";
import { createRoom, updateRoom, setRoomGroupImages } from "../api/client";
import { PageHeader, StateMessage } from "../components/AdminUI";
import LastActivityNote from "../components/LastActivityNote";
import { AlertIcon } from "../components/Icons";
import {
  FormSection,
  TextField,
  TextAreaField,
  SelectField,
  CheckboxField,
  MoneyField,
  FormActions,
  ErrorMessage,
} from "../components/FormFields";
import ImageUploader from "../components/ImageUploader";
import { useUploadTracker } from "../hooks/useUploadTracker";
import {
  LAYOUTS,
  WINDOWS,
  FURNITURES,
  ROOM_STATUSES,
} from "../utils/constants";
import { formatBuildingLabel } from "../utils/format";

// Ngày hôm nay theo giờ máy, dạng "YYYY-MM-DD" giống giá trị của ô <input type="date">
function getTodayText() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return now.getFullYear() + "-" + month + "-" + day;
}

function numberToText(value) {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value);
}

// Chuyển dữ liệu phòng từ server sang state của form.
// defaultBuilding: tòa chọn sẵn khi thêm phòng từ trang lọc theo tòa.
function roomToForm(room, defaultBuilding) {
  if (!room) {
    return {
      building: defaultBuilding,
      code: "",
      title: "",
      description: "",
      floor: "",
      layout: "studio",
      separateKitchen: false,
      size: "",
      maxOccupants: "2",
      window: "outside",
      furniture: "full",
      privateWasher: false,
      price: "",
      originalPrice: "",
      depositMonths: "1",
      minLeaseMonths: "6",
      commission: "",
      status: "available",
      availableFrom: "",
      isHot: false,
      images: [],
    };
  }

  // Ô <input type="date"> cần dạng YYYY-MM-DD
  let availableFrom = "";
  if (room.availableFrom) {
    availableFrom = room.availableFrom.slice(0, 10);
  }

  // Ngày trống đã qua thì bỏ: ô ngày không cho chọn ngày quá khứ (min = hôm nay),
  // để nguyên thì trình duyệt chặn không cho lưu form. "Sắp trống" mà đã qua ngày nghĩa là đã trống rồi.
  let status = room.status;
  if (availableFrom !== "" && availableFrom < getTodayText()) {
    availableFrom = "";
    if (status === "upcoming") {
      status = "available";
    }
  }

  let images = [];
  if (room.images) {
    images = room.images;
  }

  return {
    building: room.building,
    code: room.code,
    title: room.title || "",
    description: room.description || "",
    floor: numberToText(room.floor),
    layout: room.layout,
    separateKitchen: room.separateKitchen,
    size: numberToText(room.size),
    maxOccupants: numberToText(room.maxOccupants),
    window: room.window,
    furniture: room.furniture,
    privateWasher: room.privateWasher,
    price: numberToText(room.price),
    originalPrice: numberToText(room.originalPrice),
    depositMonths: numberToText(room.depositMonths),
    minLeaseMonths: numberToText(room.minLeaseMonths),
    commission: numberToText(room.commission),
    status: status,
    availableFrom: availableFrom,
    isHot: room.isHot,
    images: images,
  };
}

// groupCodes: mã các phòng cùng nhóm (cùng bộ ảnh), vd ["101", "201", "301", "401"]
function RoomForm({ id, initialForm, buildings, groupCodes }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [errorCode, setErrorCode] = useState("");
  // Phòng thuộc nhóm thì mặc định lưu ảnh cho cả nhóm, đỡ phải sửa từng phòng
  const [applyImagesToGroup, setApplyImagesToGroup] = useState(true);
  const { trackUpload, finishSave } = useUploadTracker();

  let isInGroup = false;
  if (id && groupCodes.length > 1) {
    isInGroup = true;
  }

  // Chọn ngày trống thì trạng thái tự khớp theo:
  //   ngày trong tương lai → "Sắp trống" (phòng đang ẩn thì giữ nguyên, vì admin chủ động ẩn)
  //   ngày hôm nay / đã qua, hoặc xoá ngày → đang "Sắp trống" thì về "Còn trống"
  // Ngày dạng "YYYY-MM-DD" nên so sánh chuỗi là so đúng thứ tự ngày.
  function handleAvailableFromChange(event) {
    const date = event.target.value;
    setForm((prev) => {
      let status = prev.status;
      if (date !== "" && date > getTodayText()) {
        if (status === "available" || status === "rented") {
          status = "upcoming";
        }
      } else if (status === "upcoming") {
        status = "available";
      }
      return { ...prev, availableFrom: date, status: status };
    });
  }

  // Chọn "Còn trống" thì bỏ ngày trống, vì phòng ở được ngay
  function handleStatusChange(event) {
    const status = event.target.value;
    setForm((prev) => {
      let availableFrom = prev.availableFrom;
      if (status === "available") {
        availableFrom = "";
      }
      return { ...prev, status: status, availableFrom: availableFrom };
    });
  }

  function handleApplyToGroupChange(event) {
    setApplyImagesToGroup(event.target.checked);
  }

  function handleChange(event) {
    const target = event.target;
    let value = target.value;
    if (target.type === "checkbox") {
      value = target.checked;
    }
    setForm((prev) => ({ ...prev, [target.name]: value }));
  }

  function handleImagesChange(images) {
    setForm((prev) => ({ ...prev, images: images }));
  }

  function handleCancel() {
    navigate("/rooms");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setErrorCode("");

    // State của form có cùng tên trường với API nên gửi thẳng lên, server tự kiểm tra và đổi kiểu
    try {
      if (id) {
        await updateRoom(id, form);
        // Lưu xong phòng này thì gắn cùng bộ ảnh cho các phòng còn lại trong nhóm
        if (isInGroup && applyImagesToGroup) {
          await setRoomGroupImages(id, form.images);
        }
      } else {
        await createRoom(form);
      }
      finishSave(form.images);
      navigate("/rooms");
    } catch (err) {
      setErrorCode(err.code);
      setSaving(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  // Gợi ý dưới ô ngày: "Sắp trống" mà chưa có ngày thì nhắc nhập, còn lại giải thích cách tự đổi trạng thái
  let availableFromHint = t("admin.rooms.availableFromHint");
  if (form.status === "upcoming" && form.availableFrom === "") {
    availableFromHint = t("admin.rooms.upcomingNeedsDate");
  }

  let errorMessage = "";
  if (errorCode) {
    errorMessage = t("errors." + errorCode);
  }

  const buildingOptions = [{ value: "", label: t("admin.rooms.chooseBuilding") }];
  for (const building of buildings) {
    buildingOptions.push({
      value: building._id,
      label: formatBuildingLabel(building),
    });
  }

  const layoutOptions = [];
  for (const layout of LAYOUTS) {
    layoutOptions.push({ value: layout, label: t("layout." + layout) });
  }

  const windowOptions = [];
  for (const item of WINDOWS) {
    windowOptions.push({ value: item, label: t("window." + item) });
  }

  const furnitureOptions = [];
  for (const item of FURNITURES) {
    furnitureOptions.push({ value: item, label: t("furniture." + item) });
  }

  const statusOptions = [];
  for (const item of ROOM_STATUSES) {
    statusOptions.push({ value: item, label: t("roomStatus." + item) });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <ErrorMessage message={errorMessage} />

      <FormSection title={t("admin.rooms.sectionBasic")}>
        <SelectField
          label={t("admin.rooms.building")}
          name="building"
          value={form.building}
          onChange={handleChange}
          options={buildingOptions}
          required
        />
        <TextField
          label={t("admin.rooms.code")}
          name="code"
          value={form.code}
          onChange={handleChange}
          required
          placeholder="101"
        />
        <TextField
          label={t("admin.rooms.floor")}
          name="floor"
          type="number"
          min="0"
          value={form.floor}
          onChange={handleChange}
          hint={t("admin.rooms.floorHint")}
        />
        <div className="sm:col-span-2 lg:col-span-3">
          <TextField
            label={t("admin.rooms.titleField")}
            name="title"
            value={form.title}
            onChange={handleChange}
          />
        </div>
        <TextAreaField
          label={t("detail.description")}
          name="description"
          value={form.description}
          onChange={handleChange}
        />
      </FormSection>

      <FormSection title={t("detail.roomInfo")}>
        <SelectField
          label={t("admin.rooms.layout")}
          name="layout"
          value={form.layout}
          onChange={handleChange}
          options={layoutOptions}
          required
        />
        <TextField
          label={t("admin.rooms.size")}
          name="size"
          type="number"
          step="any"
          min="1"
          value={form.size}
          onChange={handleChange}
        />
        <TextField
          label={t("detail.maxOccupants")}
          name="maxOccupants"
          type="number"
          min="1"
          value={form.maxOccupants}
          onChange={handleChange}
        />
        <SelectField
          label={t("detail.window")}
          name="window"
          value={form.window}
          onChange={handleChange}
          options={windowOptions}
        />
        <SelectField
          label={t("detail.furniture")}
          name="furniture"
          value={form.furniture}
          onChange={handleChange}
          options={furnitureOptions}
        />
        <div className="hidden lg:block" />
        <CheckboxField
          label={t("detail.separateKitchen")}
          name="separateKitchen"
          checked={form.separateKitchen}
          onChange={handleChange}
        />
        <CheckboxField
          label={t("detail.privateWasher")}
          name="privateWasher"
          checked={form.privateWasher}
          onChange={handleChange}
        />
      </FormSection>

      <FormSection title={t("admin.rooms.sectionPricing")}>
        <MoneyField
          label={t("admin.rooms.price")}
          name="price"
          value={form.price}
          onChange={handleChange}
          required
        />
        <MoneyField
          label={t("admin.rooms.originalPrice")}
          name="originalPrice"
          value={form.originalPrice}
          onChange={handleChange}
          hint={t("admin.rooms.originalPriceHint")}
        />
        <MoneyField
          label={t("admin.rooms.commission")}
          name="commission"
          value={form.commission}
          onChange={handleChange}
          hint={t("admin.rooms.commissionHint")}
        />
        <TextField
          label={t("admin.rooms.depositMonths")}
          name="depositMonths"
          type="number"
          min="0"
          step="0.5"
          value={form.depositMonths}
          onChange={handleChange}
        />
        <TextField
          label={t("admin.rooms.minLeaseMonths")}
          name="minLeaseMonths"
          type="number"
          min="0"
          value={form.minLeaseMonths}
          onChange={handleChange}
        />
      </FormSection>

      <FormSection title={t("admin.rooms.sectionStatus")}>
        <SelectField
          label={t("admin.rooms.status")}
          name="status"
          value={form.status}
          onChange={handleStatusChange}
          options={statusOptions}
        />
        <TextField
          label={t("admin.rooms.availableFrom")}
          name="availableFrom"
          type="date"
          value={form.availableFrom}
          onChange={handleAvailableFromChange}
          min={getTodayText()}
          hint={availableFromHint}
        />
        <div className="flex items-end">
          <CheckboxField
            label={t("admin.rooms.isHot")}
            name="isHot"
            checked={form.isHot}
            onChange={handleChange}
          />
        </div>
      </FormSection>

      <FormSection title={t("admin.images.title")}>
        {form.images.length === 0 ? (
          <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2 lg:col-span-3 dark:bg-amber-900/30 dark:text-amber-300">
            <AlertIcon className="h-4 w-4 shrink-0" />
            {t("admin.rooms.noImagesHint")}
          </p>
        ) : null}
        <ImageUploader
          images={form.images}
          onChange={handleImagesChange}
          onUploaded={trackUpload}
          driveRoomId={id}
        />
        {isInGroup ? (
          <div className="sm:col-span-2 lg:col-span-3">
            <CheckboxField
              label={t("admin.rooms.group.applyImages", { codes: groupCodes.join(", ") })}
              name="applyImagesToGroup"
              checked={applyImagesToGroup}
              onChange={handleApplyToGroupChange}
            />
          </div>
        ) : null}
      </FormSection>

      <FormActions
        saving={saving}
        saveLabel={t("admin.common.save")}
        savingLabel={t("admin.common.saving")}
        cancelLabel={t("admin.common.cancel")}
        onCancel={handleCancel}
      />
    </form>
  );
}

export default function AdminRoomFormPage() {
  const { t } = useTranslation();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const id = params.id;
  const roomResult = useAdminItem("room", id);
  const buildingsResult = useAdminBuildings(0);

  let title = t("admin.rooms.newTitle");
  if (id) {
    title = t("admin.rooms.editTitle");
  }

  let content;
  if (roomResult.loading || buildingsResult.loading) {
    content = <StateMessage>{t("common.loading")}</StateMessage>;
  } else if (roomResult.error) {
    content = <StateMessage isError>{t("errors." + roomResult.error.code)}</StateMessage>;
  } else if (buildingsResult.error) {
    content = (
      <StateMessage isError>{t("errors." + buildingsResult.error.code)}</StateMessage>
    );
  } else if (buildingsResult.buildings.length === 0) {
    // Chưa có tòa nhà thì chưa thêm phòng được
    content = (
      <StateMessage>
        {t("admin.rooms.noBuildingYet")}{" "}
        <Link
          to="/buildings/new"
          className="font-medium text-emerald-700 underline dark:text-emerald-400"
        >
          {t("admin.buildings.add")}
        </Link>
      </StateMessage>
    );
  } else {
    const defaultBuilding = searchParams.get("building") || "";
    let groupCodes = [];
    if (roomResult.item && roomResult.item.groupCodes) {
      groupCodes = roomResult.item.groupCodes;
    }
    content = (
      <RoomForm
        key={id}
        id={id}
        initialForm={roomToForm(roomResult.item, defaultBuilding)}
        buildings={buildingsResult.buildings}
        groupCodes={groupCodes}
      />
    );
  }

  return (
    <div>
      <PageHeader title={title} />
      {id ? <LastActivityNote targetId={id} /> : null}
      {content}
    </div>
  );
}
