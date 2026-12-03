import mongoose, {Schema} from 'mongoose';

export interface BaseUserDocument extends mongoose.Document {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  phoneNumber?: string;
  address?: string;
  isVerified: boolean;
  phoneVerified: boolean;
  verificationCode?: string | null;
  verificationExpiry?: Date | null;
  /** Wrong tries on the current code; the code is wiped at 5 (see auth.service). */
  verificationAttempts?: number;
  /** Refresh tokens issued before this moment are rejected (signs out other devices). */
  passwordChangedAt?: Date | null;
}

export function createBaseUserSchema<T extends BaseUserDocument>() {
  const schema = new Schema<T>(
    {
      firstName: {type: String, required: true},
      lastName: {type: String, required: true},
      email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
      },
      passwordHash: {type: String, required: true},
      phoneNumber: {type: String},
      address: {type: String},
      isVerified: {type: Boolean, default: false},
      phoneVerified: {type: Boolean, default: false},
      verificationCode: {type: String, default: null},
      verificationExpiry: {type: Date, default: null},
      verificationAttempts: {type: Number, default: 0},
      passwordChangedAt: {type: Date, default: null}
    },
    {timestamps: true}
  );

  schema.index({phoneNumber: 1}, {unique: true, sparse: true});

  return schema;
}
