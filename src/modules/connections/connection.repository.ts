import { fn, Op, col } from 'sequelize';
import { sequelize } from '@config/database';
import Connection from '@modules/connections/connection.model';
import User from '@modules/users/user.model';
import type {
  ConnectionCounts,
  ConnectionListType,
  ConnectionPerson,
  ConnectionStatus,
} from '@modules/connections/connection.types';
import type { WhereOptions } from 'sequelize';

const PERSON_ATTRIBUTES = [
  'id',
  'firstName',
  'lastName',
  'username',
  'avatar',
  'bio',
  'location',
  'isPrivate',
] as const;

const getPeopleWithRelationshipData = async (
  viewerId: number,
  peerIds: number[],
): Promise<ConnectionPerson[]> => {
  if (peerIds.length === 0) {
    return [];
  }

  const [people, relationships, followerCounts] = await Promise.all([
    User.findAll({
      where: { id: { [Op.in]: peerIds }, isActive: true },
      attributes: [...PERSON_ATTRIBUTES],
    }),
    Connection.findAll({
      where: {
        [Op.or]: [
          {
            followerId: viewerId,
            followingId: { [Op.in]: peerIds },
          },
          {
            followingId: viewerId,
            followerId: { [Op.in]: peerIds },
          },
        ],
      },
      attributes: ['followerId', 'followingId', 'status'],
    }),
    Connection.findAll({
      where: {
        followingId: { [Op.in]: peerIds },
        status: 'accepted',
      },
      attributes: [
        'followingId',
        [fn('COUNT', col('id')), 'followerCount'],
      ],
      group: ['following_id'],
    }),
  ]);

  const personById = new Map(people.map((person) => [person.id, person]));
  const followingStatus = new Map<number, ConnectionStatus>();
  const acceptedFollowsYou = new Set<number>();

  for (const relationship of relationships) {
    if (relationship.followerId === viewerId) {
      followingStatus.set(relationship.followingId, relationship.status);
    } else if (relationship.followingId === viewerId) {
      if (relationship.status === 'accepted') {
        acceptedFollowsYou.add(relationship.followerId);
      }
    }
  }

  const followerCountById = new Map(
    followerCounts.map((row) => [
      row.followingId,
      Number(row.get('followerCount') ?? 0),
    ]),
  );

  return peerIds.flatMap((id) => {
    const person = personById.get(id);
    if (!person) {
      return [];
    }
    const status = followingStatus.get(id) ?? 'none';
    const followsYou = acceptedFollowsYou.has(id);
    return [
      {
        id: person.id,
        firstName: person.firstName,
        lastName: person.lastName,
        username: person.username,
        avatar: person.avatar,
        bio: person.bio,
        location: person.location,
        isPrivate: person.isPrivate,
        followerCount: followerCountById.get(person.id) ?? 0,
        followStatus: status,
        followsYou,
        isConnected: status === 'accepted' && followsYou,
      },
    ];
  });
};

const connectionRepository = {
  searchPeople: async (
    viewerId: number,
    search: string,
    limit: number,
    offset: number,
  ) => {
    const terms = search.trim().split(/\s+/).filter(Boolean).slice(0, 5);
    const searchConditions = terms.map((term) => ({
      [Op.or]: [
        { firstName: { [Op.like]: `%${term}%` } },
        { lastName: { [Op.like]: `%${term}%` } },
        { username: { [Op.like]: `%${term}%` } },
        { bio: { [Op.like]: `%${term}%` } },
        { location: { [Op.like]: `%${term}%` } },
      ],
    }));
    const where: WhereOptions<User> = {
      [Op.and]: [
        { id: { [Op.ne]: viewerId }, isActive: true },
        ...searchConditions,
      ],
    };
    const result = await User.findAndCountAll({
      where,
      attributes: [...PERSON_ATTRIBUTES],
      order: [
        ['firstName', 'ASC'],
        ['lastName', 'ASC'],
        ['id', 'ASC'],
      ],
      limit,
      offset,
    });

    const data = await getPeopleWithRelationshipData(
      viewerId,
      result.rows.map((person) => person.id),
    );
    return { data, total: result.count };
  },

  getCounts: async (userId: number): Promise<ConnectionCounts> => {
    const relationships = await Connection.findAll({
      where: {
        [Op.or]: [{ followerId: userId }, { followingId: userId }],
      },
      attributes: ['followerId', 'followingId', 'status'],
    });
    const incoming = relationships.filter(
      (row) => row.followingId === userId,
    );
    const outgoing = relationships.filter((row) => row.followerId === userId);
    const followingIds = new Set(
      outgoing
        .filter((row) => row.status === 'accepted')
        .map((row) => row.followingId),
    );
    const mutualIds = new Set(
      incoming
        .filter(
          (row) =>
            row.status === 'accepted' && followingIds.has(row.followerId),
        )
        .map((row) => row.followerId),
    );
    return {
      followers: incoming.filter((row) => row.status === 'accepted').length,
      following: outgoing.filter((row) => row.status === 'accepted').length,
      pending: incoming.filter((row) => row.status === 'pending').length,
      connections: mutualIds.size,
    };
  },

  isAcceptedFollower: async (followerId: number, followingId: number) =>
    Boolean(
      await Connection.findOne({
        where: { followerId, followingId, status: 'accepted' },
        attributes: ['id'],
      }),
    ),

  listPeople: async (
    userId: number,
    type: ConnectionListType,
    limit: number,
    offset: number,
  ) => {
    let peerIds: number[];
    let total: number;

    if (type === 'connections') {
      const [outgoing, incoming] = await Promise.all([
        Connection.findAll({
          where: { followerId: userId, status: 'accepted' },
          attributes: ['followingId', 'createdAt'],
        }),
        Connection.findAll({
          where: { followingId: userId, status: 'accepted' },
          attributes: ['followerId', 'createdAt'],
        }),
      ]);
      const incomingByPeer = new Map(
        incoming.map((row) => [row.followerId, row.createdAt]),
      );
      const mutuals = outgoing
        .flatMap((row) => {
          const incomingDate = incomingByPeer.get(row.followingId);
          if (!incomingDate) {
            return [];
          }
          return [
            {
              id: row.followingId,
              lastActivity: Math.max(
                row.createdAt.getTime(),
                incomingDate.getTime(),
              ),
            },
          ];
        })
        .sort(
          (a, b) => b.lastActivity - a.lastActivity || b.id - a.id,
        );
      total = mutuals.length;
      peerIds = mutuals.slice(offset, offset + limit).map((row) => row.id);
    } else {
      const where =
        type === 'followers'
          ? { followingId: userId, status: 'accepted' as const }
          : type === 'following'
            ? { followerId: userId, status: 'accepted' as const }
            : { followingId: userId, status: 'pending' as const };
      const peerKey = type === 'following' ? 'followingId' : 'followerId';
      const [count, rows] = await Promise.all([
        Connection.count({ where }),
        Connection.findAll({
          where,
          attributes: [peerKey, 'createdAt'],
          order: [
            ['createdAt', 'DESC'],
            ['id', 'DESC'],
          ],
          limit,
          offset,
        }),
      ]);
      total = count;
      peerIds = rows.map((row) =>
        type === 'following' ? row.followingId : row.followerId,
      );
    }

    return {
      data: await getPeopleWithRelationshipData(userId, peerIds),
      total,
    };
  },

  follow: async (
    followerId: number,
    followingId: number,
  ): Promise<ConnectionStatus | null> =>
    sequelize.transaction(async (transaction) => {
      const target = await User.findOne({
        where: { id: followingId, isActive: true },
        attributes: ['id', 'isPrivate'],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!target) {
        return null;
      }

      const existing = await Connection.findOne({
        where: { followerId, followingId },
        transaction,
      });
      if (existing) {
        return existing.status;
      }

      const status: ConnectionStatus = target.isPrivate
        ? 'pending'
        : 'accepted';
      await Connection.create(
        { followerId, followingId, status },
        { transaction },
      );
      return status;
    }),

  unfollow: (followerId: number, followingId: number) =>
    Connection.destroy({ where: { followerId, followingId } }),

  acceptRequest: async (userId: number, followerId: number) => {
    const [updatedCount] = await Connection.update(
      { status: 'accepted' },
      {
        where: {
          followerId,
          followingId: userId,
          status: 'pending',
        },
      },
    );
    return updatedCount;
  },

  rejectRequest: (userId: number, followerId: number) =>
    Connection.destroy({
      where: { followerId, followingId: userId, status: 'pending' },
    }),

  acceptPendingRequests: (userId: number) =>
    Connection.update(
      { status: 'accepted' },
      { where: { followingId: userId, status: 'pending' } },
    ),

};

export default connectionRepository;
