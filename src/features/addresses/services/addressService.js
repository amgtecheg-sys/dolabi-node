const APIError = require('../../../utils/apiError');
const { UserAddress } = require('../models/addressModel');
const { recordAudit } = require('../../auth/services/authService');

const writableFields = ['label', 'city', 'area', 'street', 'building', 'floor', 'apartment', 'additionalDetails'];

const assignFields = (address, payload) => {
  writableFields.forEach((field) => {
    if (payload[field] !== undefined) address[field] = payload[field] || undefined;
  });
};

const clearOtherDefaults = async (userId, keepId) => {
  await UserAddress.updateMany(
    { user: userId, _id: { $ne: keepId }, isDefault: true },
    { $set: { isDefault: false } }
  );
};

const listAddresses = async (userId) => {
  return UserAddress.find({ user: userId }).sort({ isDefault: -1, createdAt: -1 });
};

const createAddress = async (user, payload, meta) => {
  const count = await UserAddress.countDocuments({ user: user._id });
  const makeDefault = payload.isDefault === true || count === 0;
  const address = new UserAddress({ user: user._id, isDefault: false });
  assignFields(address, payload);
  await address.save();
  if (makeDefault) {
    await clearOtherDefaults(user._id, address._id);
    address.isDefault = true;
    await address.save();
  }
  await recordAudit(meta, {
    actorId: user._id,
    action: 'address.created',
    targetType: 'address',
    targetId: address._id,
  });
  return address;
};

const findOwned = async (userId, addressId) => {
  const address = await UserAddress.findOne({ _id: addressId, user: userId });
  if (!address) throw new APIError('errors.addressNotFound', 404);
  return address;
};

const updateAddress = async (user, addressId, payload, meta) => {
  const address = await findOwned(user._id, addressId);
  assignFields(address, payload);

  if (payload.isDefault === true) {
    await clearOtherDefaults(user._id, address._id);
    address.isDefault = true;
    await address.save();
  } else if (payload.isDefault === false && address.isDefault) {
    const another = await UserAddress.findOne({ user: user._id, _id: { $ne: address._id } });
    if (!another) throw new APIError('errors.defaultAddressRequired', 400);
    address.isDefault = false;
    await address.save();
    another.isDefault = true;
    await another.save();
  } else {
    await address.save();
  }

  await recordAudit(meta, {
    actorId: user._id,
    action: 'address.updated',
    targetType: 'address',
    targetId: address._id,
  });
  return address;
};

const deleteAddress = async (user, addressId, meta) => {
  const address = await findOwned(user._id, addressId);
  const wasDefault = address.isDefault;
  await address.deleteOne();

  if (wasDefault) {
    const replacement = await UserAddress.findOne({ user: user._id }).sort({ createdAt: -1 });
    if (replacement) {
      replacement.isDefault = true;
      await replacement.save();
    }
  }

  await recordAudit(meta, {
    actorId: user._id,
    action: 'address.deleted',
    targetType: 'address',
    targetId: addressId,
  });
};

module.exports = { listAddresses, createAddress, updateAddress, deleteAddress };
