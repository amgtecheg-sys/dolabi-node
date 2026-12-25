const fileUrl = require('../../../utils/fileUrl');

const publicOwner = (owner) => {
  if (!owner) return null;
  return {
    id: String(owner._id || owner),
    displayName: owner.fullName || null,
  };
};

const toPublicImage = (image) => ({
  id: String(image._id),
  url: fileUrl(image.url),
  width: image.width,
  height: image.height,
  sortOrder: image.sortOrder,
  isPrimary: Boolean(image.isPrimary),
});

const primaryImage = (images = []) => images.find((image) => image.isPrimary) || images[0] || null;

const attributesObject = (attributes) => {
  if (!attributes) return {};
  if (attributes instanceof Map) return Object.fromEntries(attributes);
  return attributes;
};

const toPublicListing = (listing, images = []) => {
  const cover = primaryImage(images);
  return {
    id: String(listing._id),
    title: listing.title,
    description: listing.description,
    categoryId: String(listing.category._id || listing.category),
    subcategoryId: listing.subcategory ? String(listing.subcategory._id || listing.subcategory) : null,
    attributes: attributesObject(listing.attributes),
    size: listing.size,
    color: listing.color,
    gender: listing.gender,
    occasion: listing.occasion,
    brand: listing.brand,
    condition: listing.condition,
    listingType: listing.listingType,
    salePrice: listing.salePrice,
    rentalPrice: listing.rentalPrice,
    currency: listing.currency,
    location: listing.address
      ? {
          city: listing.address.city || null,
          area: listing.address.area || null,
        }
      : null,
    images: images.map(toPublicImage),
    coverImage: cover ? fileUrl(cover.url) : null,
    owner: publicOwner(listing.owner),
    isFeatured: listing.isFeatured,
    publishedAt: listing.publishedAt,
    createdAt: listing.createdAt,
  };
};

const toOwnerListing = (listing, images = []) => ({
  ...toPublicListing(listing, images),
  physicalItemKey: listing.physicalItemKey,
  status: listing.status,
  moderationStatus: listing.moderationStatus,
  rejectionReason: listing.rejectionReason,
  availability: listing.availability,
  addressId: listing.address ? String(listing.address._id || listing.address) : null,
  submittedAt: listing.submittedAt,
  updatedAt: listing.updatedAt,
});

const toAdminListing = (listing, images = []) => ({
  ...toOwnerListing(listing, images),
  ownerId: String(listing.owner._id || listing.owner),
  activeOrderId: listing.activeOrderId ? String(listing.activeOrderId) : null,
  imageCount: images.length,
});

module.exports = {
  toPublicListing,
  toOwnerListing,
  toAdminListing,
  toPublicImage,
};
