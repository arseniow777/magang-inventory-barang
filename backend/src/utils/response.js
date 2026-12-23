export const sendSuccess = (
  res,
  message,
  data = null,
  statusCode = 200,
  meta = null,
) => {
  const response = { success: true, message };
  if (data !== null) response.data = data;
  if (meta !== null) Object.assign(response, meta);
  return res.status(statusCode).json(response);
};

export const sendError = (res, message, statusCode = 400, errors = null) => {
  const response = { success: false, message };
  if (errors !== null) response.errors = errors;
  return res.status(statusCode).json(response);
};