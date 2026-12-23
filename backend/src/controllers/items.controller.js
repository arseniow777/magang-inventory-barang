import prisma from "../config/prisma.js";
import { sendSuccess, sendError } from "../utils/response.js";
import { createAuditLog } from "../utils/audit.js";
import {
  generateModelCode,
  generateUnitCode,
  generateMultipleUnitCodes,
} from "../utils/smartCode.js";
import { parsePaginationAndSort } from "../utils/listQuery.js";
// import fs from "fs";
// import path from "path";
// import { fileURLToPath } from "url";
import { cloudinary } from "../utils/upload.js";

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

export const createItem = async (req, res, next) => {
  try {
    const { name, category, procurement_year, quantity, location_id, pic_id } =
      req.body;

    if (
      !name ||
      !category ||
      !procurement_year ||
      !quantity ||
      !location_id ||
      !pic_id
    ) {
      return sendError(res, "Semua field wajib diisi", 400);
    }

    const location = await prisma.locations.findUnique({
      where: { id: parseInt(location_id) },
    });

    if (!location) {
      return sendError(res, "Lokasi tidak ditemukan", 404);
    }

    const model_code = await generateModelCode(
      category,
      parseInt(procurement_year),
    );

    const item = await prisma.itemMasters.create({
      data: {
        name,
        model_code,
        category,
        procurement_year: parseInt(procurement_year),
        ...(pic_id ? { pic_id: parseInt(pic_id) } : {}),
      },
    });

    const unitCodes = await generateMultipleUnitCodes(
      item.id,
      parseInt(quantity),
    );
    const unitsData = unitCodes.map((code) => ({
      unit_code: code,
      item_id: item.id,
      location_id: parseInt(location_id),
    }));

    await prisma.itemUnits.createMany({ data: unitsData });

    if (req.files && req.files.length > 0) {
      const photoData = req.files.map((file) => ({
        file_path: file.path,
        item_id: item.id,
      }));
      await prisma.itemPhotos.createMany({ data: photoData });
    }

    await createAuditLog({
      actor_id: req.user.id,
      actor_role: req.user.role,
      action: "CREATE",
      entity_type: "Items",
      entity_id: item.id,
      description: `Item ${item.name} dengan ${quantity} unit ditambahkan oleh ${req.user.username}`,
      user_agent: req.headers["user-agent"],
    });

    const itemWithDetails = await prisma.itemMasters.findUnique({
      where: { id: item.id },
      include: {
        photos: true,
        units: {
          include: { location: true },
        },
      },
    });

    return sendSuccess(res, "Item berhasil ditambahkan", itemWithDetails, 201);
  } catch (err) {
    next(err);
  }
};

export const restockItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { quantity, location_id } = req.body;

    if (!quantity || !location_id) {
      return sendError(res, "Quantity dan location_id wajib diisi", 400);
    }

    const item = await prisma.itemMasters.findUnique({
      where: { id: parseInt(id) },
    });

    if (!item) {
      return sendError(res, "Item tidak ditemukan", 404);
    }

    const location = await prisma.locations.findUnique({
      where: { id: parseInt(location_id) },
    });

    if (!location) {
      return sendError(res, "Lokasi tidak ditemukan", 404);
    }

    const unitCodes = await generateMultipleUnitCodes(
      item.id,
      parseInt(quantity),
    );
    const unitsData = unitCodes.map((code) => ({
      unit_code: code,
      item_id: item.id,
      location_id: parseInt(location_id),
    }));

    await prisma.itemUnits.createMany({ data: unitsData });

    await createAuditLog({
      actor_id: req.user.id,
      actor_role: req.user.role,
      action: "CREATE",
      entity_type: "ItemUnits",
      entity_id: item.id,
      description: `Restock ${quantity} unit untuk ${item.name} oleh ${req.user.username}`,
      user_agent: req.headers["user-agent"],
    });

    const itemWithDetails = await prisma.itemMasters.findUnique({
      where: { id: item.id },
      include: {
        photos: true,
        units: {
          include: { location: true },
        },
      },
    });

    return sendSuccess(res, "Restock berhasil", itemWithDetails, 201);
  } catch (err) {
    next(err);
  }
};

export const getItems = async (req, res, next) => {
  try {
    const { search, category, procurement_year } = req.query;
    const listQuery = parsePaginationAndSort(req.query, {
      sortFields: [
        "id",
        "name",
        "model_code",
        "category",
        "procurement_year",
        "created_at",
      ],
      defaultSortBy: "name",
    });

    if (listQuery.error) {
      return sendError(res, listQuery.error, 400);
    }

    const where = {};
    if (category) where.category = category;
    if (procurement_year) where.procurement_year = parseInt(procurement_year);
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { model_code: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
      ];
    }

    const items = await prisma.itemMasters.findMany({
      where,
      orderBy: listQuery.orderBy,
      ...(listQuery.paginationRequested
        ? { skip: listQuery.skip, take: listQuery.take }
        : {}),
      include: {
        photos: true,
        pic: {
          select: { id: true, name: true, employee_id: true },
        },
        _count: {
          select: {
            units: true,
          },
        },
      },
    });

    const itemsWithStats = await Promise.all(
      items.map(async (item) => {
        const stats = await prisma.itemUnits.groupBy({
          by: ["status"],
          where: { item_id: item.id },
          _count: true,
        });

        const statusCounts = {
          available: 0,
          borrowed: 0,
          transferred: 0,
          sold: 0,
          demolished: 0,
        };

        stats.forEach((stat) => {
          statusCounts[stat.status] = stat._count;
        });

        return {
          ...item,
          total_units: item._count.units,
          ...statusCounts,
        };
      }),
    );

    const pagination = listQuery.paginationRequested
      ? {
          total: await prisma.itemMasters.count({ where }),
          page: listQuery.page,
          limit: listQuery.limit,
        }
      : null;

    if (pagination) {
      pagination.totalPages = Math.ceil(pagination.total / pagination.limit);
    }

    return sendSuccess(
      res,
      "Data items berhasil diambil",
      itemsWithStats,
      200,
      pagination ? { pagination } : null,
    );
  } catch (err) {
    next(err);
  }
};

export const getItemById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const item = await prisma.itemMasters.findUnique({
      where: { id: parseInt(id) },
      include: {
        photos: true,
        units: {
          include: { location: true },
        },
        pic: {
          select: { id: true, name: true, employee_id: true },
        },
      },
    });

    if (!item) {
      return sendError(res, "Item tidak ditemukan", 404);
    }

    return sendSuccess(res, "Data item berhasil diambil", item);
  } catch (err) {
    next(err);
  }
};

export const updateItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, category, procurement_year } = req.body;

    const existing = await prisma.itemMasters.findUnique({
      where: { id: parseInt(id) },
    });

    if (!existing) {
      return sendError(res, "Item tidak ditemukan", 404);
    }

    const updateData = {};
    if (name) updateData.name = name;
    if (category) updateData.category = category;
    if (procurement_year != null)
      updateData.procurement_year = parseInt(procurement_year);

    const categoryChanged = category && category !== existing.category;
    const yearChanged =
      procurement_year != null &&
      parseInt(procurement_year) !== existing.procurement_year;

    if (categoryChanged || yearChanged) {
      const newCategory = category || existing.category;
      const newYear =
        procurement_year != null
          ? parseInt(procurement_year)
          : existing.procurement_year;
      const newModelCode = await generateModelCode(newCategory, newYear);
      updateData.model_code = newModelCode;

      // Update all unit codes to use the new model_code prefix
      const units = await prisma.itemUnits.findMany({
        where: { item_id: parseInt(id) },
        orderBy: { unit_code: "asc" },
      });

      for (const unit of units) {
        const suffix = unit.unit_code.split("-").slice(1).join("-");
        await prisma.itemUnits.update({
          where: { id: unit.id },
          data: { unit_code: `${newModelCode}-${suffix}` },
        });
      }
    }

    const item = await prisma.itemMasters.update({
      where: { id: parseInt(id) },
      data: updateData,
      include: { photos: true, units: true },
    });

    await createAuditLog({
      actor_id: req.user.id,
      actor_role: req.user.role,
      action: "UPDATE",
      entity_type: "Items",
      entity_id: item.id,
      description: `Item ${item.name} diupdate oleh ${req.user.username}`,
      user_agent: req.headers["user-agent"],
    });

    return sendSuccess(res, "Item berhasil diupdate", item);
  } catch (err) {
    next(err);
  }
};

export const addItemPhoto = async (req, res, next) => {
  try {
    const { id } = req.params;

    const item = await prisma.itemMasters.findUnique({
      where: { id: parseInt(id) },
      include: { photos: true },
    });

    if (!item) {
      return sendError(res, "Item tidak ditemukan", 404);
    }

    if (item.photos.length >= 3) {
      return sendError(res, "Maksimal 3 foto per item", 400);
    }

    if (!req.files || req.files.length === 0) {
      return sendError(res, "File foto tidak ditemukan", 400);
    }

    const remainingSlots = 3 - item.photos.length;
    const filesToUpload = req.files.slice(0, remainingSlots);

    const photoData = filesToUpload.map((file) => ({
      file_path: file.path,
      item_id: item.id,
    }));

    await prisma.itemPhotos.createMany({ data: photoData });

    const updatedItem = await prisma.itemMasters.findUnique({
      where: { id: parseInt(id) },
      include: { photos: true },
    });

    return sendSuccess(res, "Foto berhasil ditambahkan", updatedItem);
  } catch (err) {
    next(err);
  }
};

export const deleteItemPhoto = async (req, res, next) => {
  try {
    const { id, photoId } = req.params;

    const photo = await prisma.itemPhotos.findFirst({
      where: { id: parseInt(photoId), item_id: parseInt(id) },
    });

    if (!photo) {
      return sendError(res, "Foto tidak ditemukan", 404);
    }

    // const filePath = path.join(__dirname, "../../", photo.file_path);
    // if (fs.existsSync(filePath)) {
    //   fs.unlinkSync(filePath);
    // }

    const publicId = photo.file_path
      .split("/")
      .slice(-2)
      .join("/")
      .split(".")[0];
    await cloudinary.uploader.destroy(publicId);

    await prisma.itemPhotos.delete({ where: { id: parseInt(photoId) } });

    return sendSuccess(res, "Foto berhasil dihapus");
  } catch (err) {
    next(err);
  }
};

export const getItemConditionSummary = async (req, res, next) => {
  try {
    const stats = await prisma.itemUnits.groupBy({
      by: ["condition"],
      _count: true,
    });

    const result = {
      good: 0,
      damaged: 0,
      broken: 0,
    };

    stats.forEach((stat) => {
      result[stat.condition] = stat._count;
    });

    return sendSuccess(res, "Data kondisi barang berhasil diambil", result);
  } catch (err) {
    next(err);
  }
};
