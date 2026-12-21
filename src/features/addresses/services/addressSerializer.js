const toAddress = (address) => ({
  id: String(address._id),
  label: address.label,
  city: address.city,
  area: address.area,
  street: address.street,
  building: address.building || null,
  floor: address.floor || null,
  apartment: address.apartment || null,
  additionalDetails: address.additionalDetails || null,
  isDefault: address.isDefault,
  createdAt: address.createdAt,
  updatedAt: address.updatedAt,
});

module.exports = { toAddress };
