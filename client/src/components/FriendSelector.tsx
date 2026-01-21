import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type Friend = {
  id: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  profileImageUrl?: string | null;
};

type FriendWithRelation = {
  friend: Friend;
};

type FriendSelectorProps = {
  friends: FriendWithRelation[];
  selectedIds: string[];
  onToggle: (friendId: string) => void;
  disabled?: boolean;
};

export function FriendSelector({
  friends,
  selectedIds,
  onToggle,
  disabled = false
}: FriendSelectorProps) {
  if (friends.length === 0) {
    return <p className="text-xs text-muted-foreground italic">No friends yet</p>;
  }

  return (
    <div className="h-32 rounded border p-2 overflow-y-auto">
      <div className="space-y-1">
        {friends.map(f => {
          if (!f?.friend?.id) return null;
          const friendId = f.friend.id;
          const isSelected = selectedIds.includes(friendId);
          const displayName = f.friend.username || f.friend.firstName || f.friend.email || "Friend";
          const fallbackLetter = displayName[0]?.toUpperCase() || "?";
          
          return (
            <div 
              key={friendId}
              className={`flex items-center gap-3 p-2 rounded min-h-[44px] ${disabled ? 'opacity-50' : 'hover-elevate cursor-pointer'}`}
              onClick={() => {
                if (!disabled) {
                  onToggle(friendId);
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !disabled) {
                  onToggle(friendId);
                }
              }}
              data-testid={`friend-visibility-${friendId}`}
            >
              <Checkbox 
                checked={isSelected} 
                disabled={disabled}
                tabIndex={-1}
                className="pointer-events-none"
              />
              <Avatar className="w-6 h-6">
                <AvatarImage src={f.friend.profileImageUrl || undefined} />
                <AvatarFallback className="text-[10px]">{fallbackLetter}</AvatarFallback>
              </Avatar>
              <span className="text-sm">{displayName}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
