import {
  SupportConversationDocument,
  SupportConversationModel
} from '../models/SupportConversation.model';

export const supportConversationRepository = {
  findById: (id: string) =>
    SupportConversationModel.findById(id).exec(),

  findMostRecentByGuestSessionId: (guestSessionId: string) =>
    SupportConversationModel.findOne({guestSessionId})
      .sort({createdAt: -1})
      .exec(),

  findMostRecentByCustomerId: (customerId: string) =>
    SupportConversationModel.findOne({customerId})
      .sort({createdAt: -1})
      .exec(),

  findByGuestSessionId: (guestSessionId: string) =>
    SupportConversationModel.find({guestSessionId})
      .sort({createdAt: -1})
      .exec(),

  findByCustomerId: (customerId: string) =>
    SupportConversationModel.find({customerId})
      .sort({createdAt: -1})
      .exec(),

  /** Owner inbox: the most recently active conversations. */
  listRecent: (limit: number) =>
    SupportConversationModel.find({}).sort({lastMessageAt: -1}).limit(limit).exec(),

  listByIds: (ids: string[]) =>
    SupportConversationModel.find({_id: {$in: ids}}).exec(),

  create: (data: Partial<SupportConversationDocument>) =>
    SupportConversationModel.create(data),

  updateLastMessageAt: (id: string) =>
    SupportConversationModel.findByIdAndUpdate(
      id,
      {lastMessageAt: new Date()},
      {new: true}
    ).exec(),

  updateStatus: (id: string, status: 'open' | 'closed') =>
    SupportConversationModel.findByIdAndUpdate(
      id,
      {status},
      {new: true}
    ).exec(),

  setInquirySummary: (
    id: string,
    data: Partial<
      Pick<
        SupportConversationDocument,
        | 'category'
        | 'priority'
        | 'inquiryStatus'
        | 'pendingSince'
        | 'pendingCount'
      >
    >
  ) =>
    SupportConversationModel.findByIdAndUpdate(id, data, {new: true}).exec(),

  close: (id: string, closedBy: 'owner' | 'customer') =>
    SupportConversationModel.findByIdAndUpdate(
      id,
      {status: 'closed', closedBy, closedAt: new Date()},
      {new: true}
    ).exec(),

  reopen: (id: string) =>
    SupportConversationModel.findByIdAndUpdate(
      id,
      {status: 'open', closedBy: null, closedAt: null},
      {new: true}
    ).exec()
};
