export const parsePaginationAndSort = (
  query,
  { sortFields, defaultSortBy },
) => {
  const paginationRequested =
    query.page !== undefined || query.limit !== undefined;
  const pageValue = query.page ?? "1";
  const limitValue = query.limit ?? "20";
  const page =
    typeof pageValue === "string" && /^[1-9]\d*$/.test(pageValue)
      ? Number(pageValue)
      : Number.NaN;
  const limit =
    typeof limitValue === "string" && /^[1-9]\d*$/.test(limitValue)
      ? Number(limitValue)
      : Number.NaN;
  const sortBy = query.sortBy ?? defaultSortBy;
  const sortOrder = String(query.sortOrder ?? "asc").toLowerCase();

  if (!Number.isSafeInteger(page) || page < 1) {
    return { error: "Parameter page harus berupa bilangan bulat positif" };
  }

  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    (paginationRequested && limit > 100)
  ) {
    return {
      error: "Parameter limit harus berupa bilangan bulat antara 1 dan 100",
    };
  }

  if (!Number.isSafeInteger((page - 1) * limit)) {
    return { error: "Kombinasi page dan limit terlalu besar" };
  }

  if (!sortFields.includes(sortBy)) {
    return {
      error: `Parameter sortBy harus salah satu dari: ${sortFields.join(", ")}`,
    };
  }

  if (sortOrder !== "asc" && sortOrder !== "desc") {
    return { error: "Parameter sortOrder hanya menerima asc atau desc" };
  }

  return {
    page,
    limit,
    skip: paginationRequested ? (page - 1) * limit : undefined,
    take: paginationRequested ? limit : undefined,
    orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
    paginationRequested,
  };
};
