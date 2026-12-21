const { EventEmitter } = require('events');

const bus = new EventEmitter();
bus.setMaxListeners(50);

const emitDomainEvent = (type, payload = {}) => {
  bus.emit(type, { type, payload, occurredAt: new Date() });
  bus.emit('*', { type, payload, occurredAt: new Date() });
};

const onDomainEvent = (type, handler) => {
  bus.on(type, handler);
};

module.exports = {
  emitDomainEvent,
  onDomainEvent,
  bus,
};
