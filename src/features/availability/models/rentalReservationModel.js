const mongoose = require('mongoose');

const RESERVATION_STATUS = Object.freeze({
  HELD: 'held',
  CONFIRMED: 'confirmed',
  BLOCKED: 'blocked',
  RELEASED: 'released',
  COMPLETED: 'completed',
});

const rentalReservationSchema = new mongoose.Schema(
  {
    listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, index: true },
    bookingReference: { type: String, required: true, unique: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: Object.values(RESERVATION_STATUS), required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

rentalReservationSchema.index({ listing: 1, startDate: 1, endDate: 1, status: 1 });

const RentalReservation =
  mongoose.models.RentalReservation || mongoose.model('RentalReservation', rentalReservationSchema);

module.exports = { RentalReservation, RESERVATION_STATUS };
