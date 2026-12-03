import mongoose, {Schema} from 'mongoose';

export type NotificationType =
  | 'review_reply'
  | 'review_submitted'
  | 'review_auto_rejected'
  | 'review_requested'
  | 'order_message'
  | 'low_stock'
  | 'order_status'
  | 'new_order'
  | 'order_overdue'
  | 'order_delayed'
  | 'support_message'
  | 'pre_order'
  | 'points_adjustment'
  | 'staff_activity'
  | 'courier_booked';
export type NotificationTarget = 'customer' | 'admin' | 'cashier';

export interface NotificationDocument extends mongoose.Document {
  target: NotificationTarget;
  customerId?: mongoose.Types.ObjectId | null;
  adminId?: mongoose.Types.ObjectId | null;
  cashierId?: mongoose.Types.ObjectId | null;
  type: NotificationType;
  title: string;
  message: string;
  reviewId?: mongoose.Types.ObjectId | null;
  orderId?: mongoose.Types.ObjectId | null;
  link?: string | null;
  read: boolean;
  readAt?: Date | null;
}

const NotificationSchema = new Schema<NotificationDocument>(
  {
    target: {
      type: String,
      enum: ['customer', 'admin', 'cashier'],
      required: true
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      default: null
    },
    adminId: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    },
    cashierId: {
      type: Schema.Types.ObjectId,
      ref: 'Cashier',
      default: null
    },
    type: {
      type: String,
      enum: ['review_reply', 'review_submitted', 'review_auto_rejected', 'review_requested', 'order_message', 'low_stock', 'order_status', 'new_order', 'order_overdue', 'order_delayed', 'support_message', 'pre_order', 'points_adjustment', 'staff_activity', 'courier_booked'],
      required: true
    },
    title: {type: String, required: true},
    message: {type: String, required: true},
    reviewId: {type: Schema.Types.ObjectId, ref: 'Review', default: null},
    orderId: {type: Schema.Types.ObjectId, ref: 'Order', default: null},
    link: {type: String, default: null},
    read: {type: Boolean, default: false},
    readAt: {type: Date, default: null}
  },
  {timestamps: true}
);

NotificationSchema.index({target: 1, customerId: 1, read: 1});
NotificationSchema.index({target: 1, adminId: 1, read: 1});
NotificationSchema.index({target: 1, cashierId: 1, read: 1});
NotificationSchema.index({createdAt: -1});
// MongoDB deletes notifications 90 days old by itself, so the collection
// can't grow forever (every order adds one per staff member).
NotificationSchema.index({createdAt: 1}, {expireAfterSeconds: 90 * 24 * 60 * 60});
// Change-check poll (GET /changes): latest change per recipient.
NotificationSchema.index({target: 1, customerId: 1, updatedAt: -1});
NotificationSchema.index({target: 1, adminId: 1, updatedAt: -1});
NotificationSchema.index({target: 1, cashierId: 1, updatedAt: -1});

export const NotificationModel = mongoose.model<NotificationDocument>(
  'Notification',
  NotificationSchema,
  'notifications'
);
