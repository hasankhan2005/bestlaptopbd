import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  CustomRoleBadgeTone,
  CustomRoleDefinition,
  NavTab,
  STAFF_USER_ROLES,
  StaffAccountPublic,
  StaffUserRole,
} from '../types/store';
import {
  BASE_ROLES_FOR_CUSTOM,
  CUSTOM_ROLE_BADGE_TONES,
  enforceRoleAllowedTabs,
  getDisplayRoleName,
  MANAGEABLE_PERMISSION_OPTIONS,
  ManageablePermissionOption,
  normalizeStaffUserRole,
  STAFF_ROLE_DEFINITIONS,
} from '../utils/accountPermissions';
import { formatDateTime } from '../utils/format';

type UsersRolesSubTab = 'users' | 'roles';

export function StaffAccountsView() {
  const {
    staffUser,
    isFirebaseAdmin,
    ownerSessionUnlocked,
    sessionRestoreReady,
    getOwnerAuthHeader,
    adminSignInGoogle,
    notify,
  } = useStore();

  const [activeSubTab, setActiveSubTab] = useState<UsersRolesSubTab>('users');
  const [staffList, setStaffList] = useState<StaffAccountPublic[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRoleDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [hasOwnerToken, setHasOwnerToken] = useState<boolean>(false);

  // Add User form fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<StaffUserRole>('Cashier');
  const [selectedCustomRoleId, setSelectedCustomRoleId] = useState<string>('');
  const [statusActive, setStatusActive] = useState<boolean>(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Custom Role modal state (create / edit)
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingCustomRole, setEditingCustomRole] = useState<CustomRoleDefinition | null>(null);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleBase, setNewRoleBase] = useState<Exclude<StaffUserRole, 'Owner'>>('Manager');
  const [newRoleTone, setNewRoleTone] = useState<CustomRoleBadgeTone>('indigo');
  const [newRoleTabs, setNewRoleTabs] = useState<NavTab[]>(STAFF_ROLE_DEFINITIONS.Manager.defaultTabs);
  const [savingCustomRole, setSavingCustomRole] = useState(false);
  const [customRoleError, setCustomRoleError] = useState('');
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);

  // Selected user for link + permissions matrix
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [draftTabs, setDraftTabs] = useState<NavTab[]>(STAFF_ROLE_DEFINITIONS.Cashier.defaultTabs);
  const [savingPerms, setSavingPerms] = useState(false);
  const [regeneratingLink, setRegeneratingLink] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Edit User modal state
  const [editTarget, setEditTarget] = useState<StaffAccountPublic | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<StaffUserRole>('Cashier');
  const [editCustomRoleId, setEditCustomRoleId] = useState<string>('');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<StaffAccountPublic | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<StaffAccountPublic | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const selectedStaff = useMemo(
    () => staffList.find((s) => s.id === selectedStaffId) ?? null,
    [staffList, selectedStaffId]
  );

  const customRoleMap = useMemo(() => {
    const map = new Map<string, CustomRoleDefinition>();
    for (const r of customRoles) map.set(r.id, r);
    return map;
  }, [customRoles]);

  const activeAddCustomRole = selectedCustomRoleId
    ? customRoleMap.get(selectedCustomRoleId) ?? null
    : null;
  const activeEditCustomRole = editCustomRoleId
    ? customRoleMap.get(editCustomRoleId) ?? null
    : null;

  const selectedRoleDef = STAFF_ROLE_DEFINITIONS[activeAddCustomRole?.baseRole ?? role];
  const editRoleDef = STAFF_ROLE_DEFINITIONS[activeEditCustomRole?.baseRole ?? editRole];
  const selectedStaffRole = selectedStaff
    ? normalizeStaffUserRole(selectedStaff.accountRole, selectedStaff.allowedTabs)
    : 'Cashier';
  const selectedStaffRoleDef = STAFF_ROLE_DEFINITIONS[selectedStaffRole];
  const selectedStaffCustomRole = selectedStaff?.customRoleId
    ? customRoleMap.get(selectedStaff.customRoleId) ?? null
    : null;
  const selectedStaffBadgeClass = selectedStaffCustomRole
    ? CUSTOM_ROLE_BADGE_TONES[selectedStaffCustomRole.badgeTone]?.badgeClass ??
      CUSTOM_ROLE_BADGE_TONES.indigo.badgeClass
    : selectedStaffRoleDef.badgeClass;

  const optionLabelMap = useMemo(() => {
    const map = new Map<NavTab, string>();
    for (const opt of MANAGEABLE_PERMISSION_OPTIONS) {
      map.set(opt.id, opt.label);
    }
    return map;
  }, []);

  // Sync draft checkboxes when selected user changes
  useEffect(() => {
    if (selectedStaff) {
      const normalizedRole = normalizeStaffUserRole(
        selectedStaff.accountRole,
        selectedStaff.allowedTabs
      );
      setDraftTabs(enforceRoleAllowedTabs(normalizedRole, selectedStaff.allowedTabs));
    }
  }, [selectedStaff]);

  const loadStaffList = useCallback(async () => {
    const token = await getOwnerAuthHeader();
    const hasOwnerAuth = Boolean(token) || ownerSessionUnlocked;
    setHasOwnerToken(hasOwnerAuth);
    if (!hasOwnerAuth) return;
    setLoading(true);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const [staffRes, rolesRes] = await Promise.all([
        fetch('/api/owner/staff', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/owner/roles', {
          credentials: 'include',
          headers,
        }),
      ]);
      const data = (await staffRes.json().catch(() => ({}))) as {
        ok?: boolean;
        staff?: StaffAccountPublic[];
        error?: string;
      };
      if (staffRes.ok && data.ok && Array.isArray(data.staff)) {
        setStaffList(data.staff);
        setSelectedStaffId((prev) =>
          prev && data.staff!.some((s) => s.id === prev)
            ? prev
            : data.staff![0]?.id ?? null
        );
      } else if (data.error) {
        notify(data.error, 'error');
      }
      const rolesData = (await rolesRes.json().catch(() => ({}))) as {
        ok?: boolean;
        roles?: CustomRoleDefinition[];
      };
      if (rolesRes.ok && rolesData.ok && Array.isArray(rolesData.roles)) {
        setCustomRoles(rolesData.roles);
      }
    } catch {
      notify('Could not fetch users from server.', 'error');
    } finally {
      setLoading(false);
    }
  }, [getOwnerAuthHeader, ownerSessionUnlocked, notify]);

  const openCreateRoleModal = () => {
    setEditingCustomRole(null);
    setNewRoleName('');
    setNewRoleDesc('');
    setNewRoleBase('Manager');
    setNewRoleTone('indigo');
    setNewRoleTabs([...STAFF_ROLE_DEFINITIONS.Manager.defaultTabs]);
    setCustomRoleError('');
    setRoleModalOpen(true);
  };

  const openEditRoleModal = (customRole: CustomRoleDefinition) => {
    setEditingCustomRole(customRole);
    setNewRoleName(customRole.name);
    setNewRoleDesc(customRole.description || '');
    setNewRoleBase(customRole.baseRole);
    setNewRoleTone(customRole.badgeTone || 'indigo');
    setNewRoleTabs(
      enforceRoleAllowedTabs(customRole.baseRole, customRole.allowedTabs).filter(
        (t) => t !== 'staff-accounts' && t !== 'settings'
      )
    );
    setCustomRoleError('');
    setRoleModalOpen(true);
  };

  const handleSaveCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomRoleError('');
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) {
      setCustomRoleError('Owner authentication required.');
      return;
    }
    const cleanName = newRoleName.trim();
    if (cleanName.length < 2) {
      setCustomRoleError('Enter a role name (at least 2 characters).');
      return;
    }
    const clampedTabs = enforceRoleAllowedTabs(newRoleBase, newRoleTabs).filter(
      (t) => t !== 'staff-accounts' && t !== 'settings'
    );
    if (clampedTabs.length === 0) {
      setCustomRoleError('Select at least one allowed module.');
      return;
    }
    setSavingCustomRole(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const isEdit = Boolean(editingCustomRole);
      const url = isEdit
        ? `/api/owner/roles/${encodeURIComponent(editingCustomRole!.id)}`
        : '/api/owner/roles';
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: cleanName,
          description: newRoleDesc.trim(),
          baseRole: newRoleBase,
          allowedTabs: clampedTabs,
          badgeTone: newRoleTone,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        role?: CustomRoleDefinition;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.role) {
        setCustomRoleError(data.error || 'Could not save role.');
        return;
      }
      if (isEdit) {
        setCustomRoles((prev) => prev.map((r) => (r.id === data.role!.id ? data.role! : r)));
        // Refresh staff list so synced customRoleName / allowedTabs reflect live
        void loadStaffList();
        notify(`Role "${data.role.name}" updated!`);
      } else {
        setCustomRoles((prev) => [data.role!, ...prev]);
        setSelectedCustomRoleId(data.role.id);
        setRole(data.role.baseRole);
        notify(`New role "${data.role.name}" added!`);
      }
      setRoleModalOpen(false);
    } catch {
      setCustomRoleError('Network error while saving role.');
    } finally {
      setSavingCustomRole(false);
    }
  };

  const handleDeleteCustomRole = async (customRole: CustomRoleDefinition) => {
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) {
      notify('Owner authentication required.', 'error');
      return;
    }
    setDeletingRoleId(customRole.id);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'BestLaptopBD' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/owner/roles/${encodeURIComponent(customRole.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers,
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not delete role.', 'error');
        return;
      }
      setCustomRoles((prev) => prev.filter((r) => r.id !== customRole.id));
      if (selectedCustomRoleId === customRole.id) setSelectedCustomRoleId('');
      notify(`Role "${customRole.name}" deleted.`, 'info');
    } catch {
      notify('Network error deleting role.', 'error');
    } finally {
      setDeletingRoleId(null);
    }
  };

  useEffect(() => {
    void loadStaffList();
  }, [isFirebaseAdmin, ownerSessionUnlocked, sessionRestoreReady, staffUser?.id, loadStaffList]);

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      const res = await adminSignInGoogle();
      if (!res.ok) {
        notify(res.error || 'Owner sign-in failed.', 'error');
      } else {
        notify('Owner Google account connected!', 'success');
      }
    } finally {
      setConnectingGoogle(false);
    }
  };

  const buildAccountInviteUrl = (inviteCode: string): string => {
    const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
    if (typeof window === 'undefined') return `${base}/?account=${inviteCode}`;
    return `${window.location.origin}${base}/?account=${encodeURIComponent(inviteCode)}`;
  };

  const handleCopyInviteLink = async (staff: StaffAccountPublic) => {
    const url = buildAccountInviteUrl(staff.inviteCode);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(staff.id);
      notify(`Login link copied for ${staff.name}!`);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === staff.id ? null : cur));
      }, 2500);
    } catch {
      notify('Could not copy automatically. Please select and copy the URL.', 'info');
    }
  };

  const handleCopyInviteDetails = async (staff: StaffAccountPublic) => {
    const url = buildAccountInviteUrl(staff.inviteCode);
    const userRole = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
    const lines = [
      `Best Laptop BD — ${userRole} Login`,
      `Name: ${staff.name}`,
      `Login Link: ${url}`,
      `Phone: ${staff.phone}`,
      ...(staff.email ? [`Gmail: ${staff.email}`] : []),
      `Password: (Use the password set by the Owner)`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      notify(`Login info copied for ${staff.name} (without password).`);
    } catch {
      notify('Could not copy login info automatically.', 'info');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) {
      setCreateError('Only an Owner session can add users. Please unlock as Owner first.');
      return;
    }
    if (name.trim().length < 2) {
      setCreateError('Enter full name (at least 2 characters).');
      return;
    }
    if (phone.replace(/\D/g, '').length < 6) {
      setCreateError('Enter a valid phone number.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setCreateError('Enter a valid Gmail / email address or leave it blank.');
      return;
    }
    if (password.length < 6) {
      setCreateError('Password must be at least 6 characters.');
      return;
    }

    setCreating(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch('/api/owner/staff', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: cleanEmail || undefined,
          password,
          accountRole: activeAddCustomRole ? activeAddCustomRole.baseRole : role,
          customRoleId: activeAddCustomRole ? activeAddCustomRole.id : undefined,
          active: statusActive,
          allowedTabs: activeAddCustomRole
            ? activeAddCustomRole.allowedTabs
            : STAFF_ROLE_DEFINITIONS[role].defaultTabs,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        staff?: StaffAccountPublic;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.staff) {
        setCreateError(data.error || 'Failed to add user.');
        return;
      }
      setStaffList((prev) => [data.staff!, ...prev]);
      setSelectedStaffId(data.staff.id);
      setDraftTabs(data.staff.allowedTabs ?? STAFF_ROLE_DEFINITIONS[role].defaultTabs);
      setName('');
      setPhone('');
      setEmail('');
      setPassword('');
      setStatusActive(true);
      notify(`${data.staff.name} added as ${getDisplayRoleName(data.staff)}!`);
    } catch {
      setCreateError('Network error while adding user.');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (staff: StaffAccountPublic) => {
    const resolvedRole = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
    setEditTarget(staff);
    setEditName(staff.name);
    setEditPhone(staff.phone);
    setEditCustomRoleId(staff.customRoleId || '');
    setEditEmail(staff.email || '');
    setEditRole(resolvedRole);
    setEditActive(staff.active);
    setEditPassword('');
    setShowEditPassword(false);
    setEditError('');
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) {
      setEditError('Owner authentication required.');
      return;
    }
    if (editName.trim().length < 2) {
      setEditError('Full name must be at least 2 characters.');
      return;
    }
    if (editPhone.replace(/\D/g, '').length < 6) {
      setEditError('Enter a valid phone number.');
      return;
    }
    const cleanEmail = editEmail.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setEditError('Enter a valid email address or leave blank.');
      return;
    }
    if (editPassword && editPassword.length < 6) {
      setEditError('New password must be at least 6 characters.');
      return;
    }

    const prevRole = normalizeStaffUserRole(editTarget.accountRole, editTarget.allowedTabs);
    const chosenCustomRole = editCustomRoleId ? customRoleMap.get(editCustomRoleId) : undefined;
    const effectiveEditRole = chosenCustomRole ? chosenCustomRole.baseRole : editRole;
    const nextTabs = chosenCustomRole
      ? enforceRoleAllowedTabs(chosenCustomRole.baseRole, chosenCustomRole.allowedTabs)
      : prevRole !== effectiveEditRole
      ? STAFF_ROLE_DEFINITIONS[effectiveEditRole].defaultTabs
      : enforceRoleAllowedTabs(effectiveEditRole, editTarget.allowedTabs);

    setSavingEdit(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`/api/owner/staff/${encodeURIComponent(editTarget.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim(),
          email: cleanEmail,
          accountRole: effectiveEditRole,
          customRoleId: chosenCustomRole ? chosenCustomRole.id : null,
          active: editActive,
          allowedTabs: nextTabs,
          ...(editPassword ? { password: editPassword } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        staff?: StaffAccountPublic;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.staff) {
        setEditError(data.error || 'Could not update user.');
        return;
      }
      setStaffList((prev) => prev.map((s) => (s.id === editTarget.id ? data.staff! : s)));
      if (selectedStaffId === editTarget.id) {
        setDraftTabs(data.staff.allowedTabs ?? nextTabs);
      }
      notify(`Updated ${data.staff.name} (${getDisplayRoleName(data.staff)})`);
      setEditTarget(null);
    } catch {
      setEditError('Network error while saving user changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleDraftTab = (tab: NavTab) => {
    if (!selectedStaffRoleDef.allowedMaxTabs.includes(tab)) return;
    setDraftTabs((prev) =>
      prev.includes(tab) ? prev.filter((t) => t !== tab) : [...prev, tab]
    );
  };

  const hasUnsavedPermChanges = useMemo(() => {
    if (!selectedStaff) return false;
    const currentEnforced = enforceRoleAllowedTabs(selectedStaffRole, selectedStaff.allowedTabs);
    const savedSet = new Set(currentEnforced);
    if (savedSet.size !== draftTabs.length) return true;
    return draftTabs.some((t) => !savedSet.has(t));
  }, [selectedStaff, selectedStaffRole, draftTabs]);

  const handleSavePermissions = async () => {
    if (!selectedStaff) return;
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) {
      notify('Owner authentication required to update permissions.', 'error');
      return;
    }
    const clampedTabs = enforceRoleAllowedTabs(selectedStaffRole, draftTabs);
    setSavingPerms(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(
        `/api/owner/staff/${encodeURIComponent(selectedStaff.id)}/permissions`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers,
          body: JSON.stringify({ allowedTabs: clampedTabs }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        staff?: StaffAccountPublic;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.staff) {
        notify(data.error || 'Could not update permissions.', 'error');
        return;
      }
      setStaffList((prev) => prev.map((s) => (s.id === selectedStaff.id ? data.staff! : s)));
      notify(
        `Permissions saved for ${data.staff.name} (${data.staff.allowedTabs.length} options enabled)`
      );
    } catch {
      notify('Network error saving permissions.', 'error');
    } finally {
      setSavingPerms(false);
    }
  };

  const handleRegenerateInviteLink = async () => {
    if (!selectedStaff) return;
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) {
      notify('Owner authentication required.', 'error');
      return;
    }
    setRegeneratingLink(true);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(
        `/api/owner/staff/${encodeURIComponent(selectedStaff.id)}/regenerate-link`,
        {
          method: 'POST',
          credentials: 'include',
          headers,
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        staff?: StaffAccountPublic;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.staff) {
        notify(data.error || 'Could not regenerate link.', 'error');
        return;
      }
      setStaffList((prev) => prev.map((s) => (s.id === selectedStaff.id ? data.staff! : s)));
      notify(`New login link generated for ${data.staff.name}`);
    } catch {
      notify('Network error regenerating link.', 'error');
    } finally {
      setRegeneratingLink(false);
    }
  };

  const handleToggleActive = async (staff: StaffAccountPublic) => {
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) {
      notify('Owner authentication required.', 'error');
      return;
    }
    setTogglingId(staff.id);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`/api/owner/staff/${encodeURIComponent(staff.id)}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers,
        body: JSON.stringify({ active: !staff.active }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        staff?: StaffAccountPublic;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.staff) {
        notify(data.error || 'Could not update user status.', 'error');
        return;
      }
      setStaffList((prev) => prev.map((s) => (s.id === staff.id ? data.staff! : s)));
      notify(
        data.staff.active
          ? `${data.staff.name} activated`
          : `${data.staff.name} deactivated & signed out`,
        data.staff.active ? 'success' : 'info'
      );
    } catch {
      notify('Network error updating user status.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) return;
    setResetError('');
    if (resetPasswordVal.length < 6) {
      setResetError('New password must be at least 6 characters.');
      return;
    }
    setResetting(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(
        `/api/owner/staff/${encodeURIComponent(resetTarget.id)}/password`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers,
          body: JSON.stringify({ password: resetPasswordVal }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        staff?: StaffAccountPublic;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.staff) {
        setResetError(data.error || 'Failed to reset password.');
        return;
      }
      setStaffList((prev) => prev.map((s) => (s.id === resetTarget.id ? data.staff! : s)));
      notify(`Password updated for ${resetTarget.name}. Active sessions invalidated.`);
      setResetTarget(null);
      setResetPasswordVal('');
    } catch {
      setResetError('Network error resetting password.');
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    const token = await getOwnerAuthHeader();
    if (!token && !ownerSessionUnlocked) return;
    setDeleting(true);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'BestLaptopBD',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(
        `/api/owner/staff/${encodeURIComponent(deleteTarget.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
          headers,
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not delete user.', 'error');
        return;
      }
      setStaffList((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (selectedStaffId === deleteTarget.id) {
        setSelectedStaffId(null);
      }
      notify(`User "${deleteTarget.name}" permanently deleted`, 'info');
      setDeleteTarget(null);
    } catch {
      notify('Network error deleting user.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = staffList.filter((s) => s.active).length;
  const inactiveCount = staffList.length - activeCount;

  const groupedOptions = useMemo(() => {
    const groups: ManageablePermissionOption['group'][] = [
      'Operations & Finance',
      'Catalog & Inventory',
      'Storefront, Marketing & Settings',
    ];
    return groups.map((group) => ({
      key: group,
      label: group,
      options: MANAGEABLE_PERMISSION_OPTIONS.filter((opt) => opt.group === group),
    }));
  }, []);

  const roleCounts = useMemo(() => {
    const counts = new Map<StaffUserRole, number>();
    for (const r of STAFF_USER_ROLES) counts.set(r, 0);
    for (const s of staffList) {
      const r = normalizeStaffUserRole(s.accountRole, s.allowedTabs);
      counts.set(r, (counts.get(r) ?? 0) + 1);
    }
    return counts;
  }, [staffList]);

  return (
    <div className="space-y-6">
      {/* Header + Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#3749BB]" />
            Users &amp; Roles
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Add staff &amp; owner users, assign role-based permissions enforced on the server, and manage active status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveSubTab('users')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                activeSubTab === 'users'
                  ? 'bg-[#081621] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Users ({staffList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('roles')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                activeSubTab === 'roles'
                  ? 'bg-[#081621] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Roles &amp; Permissions
            </button>
          </div>

          {hasOwnerToken && (
            <button
              type="button"
              onClick={loadStaffList}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>
      </div>

      {/* Owner Auth Banner */}
      {!hasOwnerToken && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                Owner Authentication Required
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Only the Owner can add users, change user roles, or deactivate accounts. Sign in with Owner PIN or Owner Google account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleConnectGoogle}
            disabled={connectingGoogle}
            className="px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg shrink-0 cursor-pointer"
          >
            {connectingGoogle ? 'Connecting...' : 'Connect Owner Google Account'}
          </button>
        </div>
      )}

      {activeSubTab === 'roles' ? (
        <div className="space-y-6">
          {/* Custom Roles Section */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Custom Roles ({customRoles.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create your own role names with tailored module access for your shop team.
                </p>
              </div>
              <button
                type="button"
                disabled={!hasOwnerToken}
                onClick={openCreateRoleModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer self-start"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Custom Role
              </button>
            </div>

            {customRoles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700">No custom roles yet</p>
                <p className="text-xs text-slate-500">
                  Click &ldquo;Add Custom Role&rdquo; to create roles like Senior Accountant, Social Media Admin, or Delivery Lead.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {customRoles.map((cr) => {
                  const tone = CUSTOM_ROLE_BADGE_TONES[cr.badgeTone] ?? CUSTOM_ROLE_BADGE_TONES.indigo;
                  const assignedCount = staffList.filter((s) => s.customRoleId === cr.id).length;
                  return (
                    <div
                      key={cr.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3.5 hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${tone.badgeClass}`}
                            >
                              {cr.name}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              Base: {cr.baseRole}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-num text-slate-500 shrink-0">
                            {assignedCount} user{assignedCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        {cr.description && (
                          <p className="text-xs text-slate-600 leading-relaxed">{cr.description}</p>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          {cr.allowedTabs.map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold"
                            >
                              {optionLabelMap.get(t) ?? t}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditRoleModal(cr)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={deletingRoleId === cr.id}
                            onClick={() => void handleDeleteCustomRole(cr)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCustomRoleId(cr.id);
                            setRole(cr.baseRole);
                            setActiveSubTab('users');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Assign User
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Default System Roles */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800 px-0.5">Default System Roles</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {STAFF_USER_ROLES.map((r) => {
                const def = STAFF_ROLE_DEFINITIONS[r];
                const count = roleCounts.get(r) ?? 0;
                return (
                  <div
                    key={r}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-xs font-bold border ${def.badgeClass}`}
                          >
                            {def.role}
                          </span>
                          <span className="text-xs font-semibold text-slate-700">
                            {def.tagline}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono-num text-slate-500">
                          {count} user{count === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        <p className="text-slate-700">
                          <strong className="text-emerald-700">Can do:</strong> {def.canSummary}
                        </p>
                        <p className="text-slate-600">
                          <strong className="text-rose-700">Cannot do:</strong> {def.cannotSummary}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {def.defaultTabs.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold"
                          >
                            {optionLabelMap.get(t) ?? t}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomRoleId('');
                          setRole(r);
                          setActiveSubTab('users');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add {r}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Total Users</p>
                <p className="text-2xl font-bold font-mono-num text-slate-900 mt-0.5">
                  {staffList.length}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Active Users</p>
                <p className="text-2xl font-bold font-mono-num text-emerald-600 mt-0.5">
                  {activeCount}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Inactive Users</p>
                <p className="text-2xl font-bold font-mono-num text-slate-500 mt-0.5">
                  {inactiveCount}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center">
                <UserX className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Section 1: Add User Form */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#EF4A23]" />
                <h3 className="text-sm font-bold text-slate-900">Add User</h3>
              </div>
              <span className="text-[11px] text-slate-500">
                Permissions for the chosen Role apply automatically (and are enforced on the server)
              </span>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="add-user-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Full Name *
                  </label>
                  <input
                    id="add-user-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahim Ahmed"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="add-user-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Phone Number *
                  </label>
                  <input
                    id="add-user-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 01711000000"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="add-user-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Password (min 6 chars) *
                  </label>
                  <div className="relative">
                    <input
                      id="add-user-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="add-user-role"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Role *
                    </label>
                    <button
                      type="button"
                      disabled={!hasOwnerToken}
                      onClick={openCreateRoleModal}
                      className="text-[11px] font-semibold text-[#3749BB] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      + New Role
                    </button>
                  </div>
                  <select
                    id="add-user-role"
                    value={activeAddCustomRole ? `custom:${activeAddCustomRole.id}` : role}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith('custom:')) {
                        const cid = val.slice('custom:'.length);
                        const found = customRoleMap.get(cid);
                        if (found) {
                          setSelectedCustomRoleId(found.id);
                          setRole(found.baseRole);
                        }
                      } else {
                        setSelectedCustomRoleId('');
                        setRole(val as StaffUserRole);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    <optgroup label="Default Roles">
                      {STAFF_USER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </optgroup>
                    {customRoles.length > 0 && (
                      <optgroup label="Custom Roles">
                        {customRoles.map((cr) => (
                          <option key={cr.id} value={`custom:${cr.id}`}>
                            {cr.name} ({cr.baseRole})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="add-user-status"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Status *
                  </label>
                  <select
                    id="add-user-status"
                    value={statusActive ? 'Active' : 'Inactive'}
                    onChange={(e) => setStatusActive(e.target.value === 'Active')}
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="add-user-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Gmail / Email <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="add-user-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. staff@gmail.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>
              </div>

              {/* Role Permission Summary below dropdown */}
              <div
                data-testid="add-user-role-summary"
                className={`rounded-xl border p-3.5 space-y-2 ${
                  activeAddCustomRole
                    ? CUSTOM_ROLE_BADGE_TONES[activeAddCustomRole.badgeTone].panelBorderClass
                    : selectedRoleDef.panelBorderClass
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                        activeAddCustomRole
                          ? CUSTOM_ROLE_BADGE_TONES[activeAddCustomRole.badgeTone].badgeClass
                          : selectedRoleDef.badgeClass
                      }`}
                    >
                      {activeAddCustomRole ? activeAddCustomRole.name : selectedRoleDef.role}
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {activeAddCustomRole
                        ? activeAddCustomRole.description || `Custom role based on ${activeAddCustomRole.baseRole}`
                        : selectedRoleDef.tagline}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    {(activeAddCustomRole ? activeAddCustomRole.allowedTabs : selectedRoleDef.defaultTabs).length} modules auto-enabled
                  </span>
                </div>

                {!activeAddCustomRole && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    <p className="text-slate-700">
                      <strong className="text-emerald-700">Can do:</strong> {selectedRoleDef.canSummary}
                    </p>
                    <p className="text-slate-700">
                      <strong className="text-rose-700">Cannot do:</strong>{' '}
                      {selectedRoleDef.cannotSummary}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {(activeAddCustomRole
                    ? activeAddCustomRole.allowedTabs
                    : selectedRoleDef.defaultTabs
                  ).map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded bg-white/90 border border-slate-200 text-slate-700 text-[10px] font-semibold"
                    >
                      {optionLabelMap.get(t) ?? t}
                    </span>
                  ))}
                </div>
              </div>

              {createError && (
                <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {createError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500">
                  Users sign in at their generated link using Phone Number (or Gmail) and Password.
                </p>
                <button
                  type="submit"
                  disabled={creating || !hasOwnerToken}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {creating ? 'Adding User...' : 'Add User & Apply Role'}
                </button>
              </div>
            </form>
          </div>

          {/* Section 2: Users Directory */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Users ({staffList.length})
              </h3>
              <span className="text-[11px] text-slate-500">
                Only the Owner can add users, edit roles, or deactivate accounts
              </span>
            </div>

            {loading && staffList.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading users...</div>
            ) : staffList.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-700">No users added yet</p>
                <p className="text-xs text-slate-500">
                  Use the Add User form above to create accounts with a Role and direct login link.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {staffList.map((staff) => {
                  const isSelected = selectedStaffId === staff.id;
                  const isCurrentSelf = staffUser?.id === staff.id;
                  const userRole = normalizeStaffUserRole(staff.accountRole, staff.allowedTabs);
                  const roleDef = STAFF_ROLE_DEFINITIONS[userRole];
                  const tabs = enforceRoleAllowedTabs(userRole, staff.allowedTabs);

                  return (
                    <div
                      key={staff.id}
                      data-testid={`user-row-${staff.id}`}
                      className={`p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-[#3749BB]/[0.04]' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">{staff.name}</p>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                              staff.customRoleId && customRoleMap.get(staff.customRoleId)
                                ? CUSTOM_ROLE_BADGE_TONES[
                                    customRoleMap.get(staff.customRoleId)!.badgeTone
                                  ].badgeClass
                                : roleDef.badgeClass
                            }`}
                          >
                            {getDisplayRoleName(staff)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                              staff.active
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {staff.active ? 'Active' : 'Inactive'}
                          </span>
                          {isCurrentSelf && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              You
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 font-mono-num text-slate-700">
                            <Phone className="w-3.5 h-3.5" />
                            {staff.phone}
                          </span>
                          {staff.email && (
                            <span className="inline-flex items-center gap-1 text-slate-700">
                              <Mail className="w-3.5 h-3.5" />
                              {staff.email}
                            </span>
                          )}
                          <span>Created: {formatDateTime(staff.createdAt)}</span>
                          <span>
                            Last login:{' '}
                            {staff.lastLoginAt ? formatDateTime(staff.lastLoginAt) : 'Never'}
                          </span>
                        </div>

                        {tabs.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {tabs.slice(0, 6).map((t) => (
                              <span
                                key={t}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold"
                              >
                                <CheckSquare className="w-2.5 h-2.5 text-emerald-600" />
                                {optionLabelMap.get(t) ?? t}
                              </span>
                            ))}
                            {tabs.length > 6 && (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold">
                                +{tabs.length - 6} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(staff)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#3749BB]" />
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled={togglingId === staff.id || isCurrentSelf}
                          onClick={() => void handleToggleActive(staff)}
                          title={
                            isCurrentSelf
                              ? 'You cannot deactivate your own active session'
                              : undefined
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                            staff.active
                              ? 'border-amber-200 text-amber-800 bg-amber-50 hover:bg-amber-100'
                              : 'border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                          }`}
                        >
                          {staff.active ? (
                            <>
                              <UserX className="w-3.5 h-3.5" />
                              Deactivate
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Activate
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedStaffId(staff.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            isSelected
                              ? 'border-[#3749BB] bg-[#3749BB] text-white'
                              : 'border-[#3749BB]/30 bg-blue-50/70 hover:bg-blue-100/70 text-[#3749BB]'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Permissions &amp; Link
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopyInviteLink(staff)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          {copiedId === staff.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedId === staff.id ? 'Copied' : 'Link'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(staff);
                            setResetPasswordVal('');
                            setResetError('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Password
                        </button>

                        <button
                          type="button"
                          disabled={isCurrentSelf}
                          onClick={() => setDeleteTarget(staff)}
                          aria-label={`Delete ${staff.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 3: Generated Link + Role-Scoped Permissions Matrix */}
          {selectedStaff && (
            <div className="bg-white border-2 border-[#3749BB]/25 rounded-xl overflow-hidden shadow-sm">
              <div className="bg-[#081621] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#EF4A23]">
                      <Link2 className="w-3.5 h-3.5" />
                      User Link &amp; Role Permissions
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/10 text-xs font-bold text-white">
                      {selectedStaff.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold border ${selectedStaffBadgeClass}`}
                    >
                      {getDisplayRoleName(selectedStaff)}
                    </span>
                    <span className="text-xs text-slate-300 font-mono-num">
                      {selectedStaff.phone}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {selectedStaffCustomRole
                      ? `Custom role (${selectedStaffCustomRole.baseRole} security cap) — modules outside ${selectedStaffCustomRole.baseRole} policy stay locked.`
                      : `Role cap: ${selectedStaffRoleDef.tagline} — options outside this role's security policy remain locked on both UI and server.`}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                  <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-1.5 max-w-full">
                    <code className="text-xs text-emerald-300 font-mono-num truncate max-w-[260px] sm:max-w-[340px]">
                      {buildAccountInviteUrl(selectedStaff.inviteCode)}
                    </code>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteLink(selectedStaff)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EF4A23] hover:bg-[#d83e19] text-white text-xs font-bold cursor-pointer"
                    >
                      {copiedId === selectedStaff.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteDetails(selectedStaff)}
                      title="Copy Name, Role, Link, and Phone/Gmail for WhatsApp (without password)"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#3749BB] hover:bg-[#2c3ca0] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Info
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRegenerateInviteLink()}
                      disabled={regeneratingLink}
                      title="Generate a fresh link code (invalidates old link)"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${regeneratingLink ? 'animate-spin' : ''}`} />
                      New Link
                    </button>
                  </div>
                </div>
              </div>
              <div className="bg-blue-50/70 border-b border-blue-100 px-5 py-2.5 text-[11px] text-slate-700">
                <strong>Tip:</strong> Send this link to {selectedStaff.name} so they can sign in with their Phone/Gmail and Password. If you open it in this same browser while logged in as Owner, the sign-in modal will let you switch accounts directly.
              </div>

              <div className="p-5 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-[#3749BB]" />
                      Allowed Modules for {selectedStaff.name} ({draftTabs.length} of{' '}
                      {selectedStaffRoleDef.allowedMaxTabs.length} allowed for {selectedStaffRole})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedStaffRoleDef.canSummary}. Blocked: {selectedStaffRoleDef.cannotSummary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftTabs([...selectedStaffRoleDef.defaultTabs])}
                      className="px-2.5 py-1.5 text-[11px] font-semibold border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Role Default
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftTabs([...selectedStaffRoleDef.allowedMaxTabs])}
                      className="px-2.5 py-1.5 text-[11px] font-semibold border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Max for {selectedStaffRole}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSavePermissions()}
                      disabled={savingPerms || !hasUnsavedPermChanges}
                      className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        hasUnsavedPermChanges
                          ? 'bg-[#3749BB] hover:bg-[#2a3998] text-white'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                      }`}
                    >
                      {savingPerms ? (
                        'Saving...'
                      ) : hasUnsavedPermChanges ? (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          Save Permissions
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Saved
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  {groupedOptions.map((group) => (
                    <div
                      key={group.key}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-600 px-1 flex items-center justify-between">
                        <span>{group.label}</span>
                        <span className="font-mono-num text-[11px] text-slate-500">
                          {group.options.filter((o) => draftTabs.includes(o.id)).length}/
                          {group.options.length}
                        </span>
                      </p>

                      <div className="space-y-1.5">
                        {group.options.map((opt) => {
                          const allowedByRole = selectedStaffRoleDef.allowedMaxTabs.includes(opt.id);
                          const checked = allowedByRole && draftTabs.includes(opt.id);
                          return (
                            <label
                              key={opt.id}
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors select-none ${
                                !allowedByRole
                                  ? 'bg-slate-100/70 border-slate-200/70 opacity-60 cursor-not-allowed'
                                  : checked
                                  ? 'bg-white border-[#3749BB]/40 shadow-[0_1px_2px_rgba(55,73,187,0.08)] cursor-pointer'
                                  : 'bg-white/60 border-slate-200/80 hover:bg-white cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!allowedByRole}
                                onChange={() => toggleDraftTab(opt.id)}
                                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#3749BB] focus:ring-[#3749BB] cursor-pointer disabled:cursor-not-allowed shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-900">
                                    {opt.label}
                                  </span>
                                  {!allowedByRole && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-600">
                                      <Lock className="w-2.5 h-2.5" />
                                      Locked for {selectedStaffRole}
                                    </span>
                                  )}
                                  {allowedByRole && opt.sensitive && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                      Finance / Cost
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                                  {opt.description}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Edit User Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setEditTarget(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[#EF4A23]" />
                <h4 className="text-sm font-bold">Edit User — {editTarget.name}</h4>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditUser} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Role *
                  </label>
                  <select
                    value={activeEditCustomRole ? `custom:${activeEditCustomRole.id}` : editRole}
                    disabled={staffUser?.id === editTarget.id}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith('custom:')) {
                        const cid = val.slice('custom:'.length);
                        const found = customRoleMap.get(cid);
                        if (found) {
                          setEditCustomRoleId(found.id);
                          setEditRole(found.baseRole);
                        }
                      } else {
                        setEditCustomRoleId('');
                        setEditRole(val as StaffUserRole);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB] disabled:opacity-60"
                  >
                    <optgroup label="Default Roles">
                      {STAFF_USER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </optgroup>
                    {customRoles.length > 0 && (
                      <optgroup label="Custom Roles">
                        {customRoles.map((cr) => (
                          <option key={cr.id} value={`custom:${cr.id}`}>
                            {cr.name} ({cr.baseRole})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status *
                  </label>
                  <select
                    value={editActive ? 'Active' : 'Inactive'}
                    disabled={staffUser?.id === editTarget.id}
                    onChange={(e) => setEditActive(e.target.value === 'Active')}
                    className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB] disabled:opacity-60"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gmail / Email (optional)
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="Optional email"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    New Password (optional)
                  </label>
                  <div className="relative">
                    <input
                      type={showEditPassword ? 'text' : 'password'}
                      minLength={6}
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="Leave blank to keep current"
                      className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showEditPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  activeEditCustomRole
                    ? CUSTOM_ROLE_BADGE_TONES[activeEditCustomRole.badgeTone]?.panelBorderClass ??
                      CUSTOM_ROLE_BADGE_TONES.indigo.panelBorderClass
                    : editRoleDef.panelBorderClass
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                      activeEditCustomRole
                        ? CUSTOM_ROLE_BADGE_TONES[activeEditCustomRole.badgeTone]?.badgeClass ??
                          CUSTOM_ROLE_BADGE_TONES.indigo.badgeClass
                        : editRoleDef.badgeClass
                    }`}
                  >
                    {activeEditCustomRole ? activeEditCustomRole.name : editRoleDef.role}
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {activeEditCustomRole
                      ? activeEditCustomRole.description ||
                        `Custom role based on ${activeEditCustomRole.baseRole}`
                      : editRoleDef.tagline}
                  </span>
                </div>
                {activeEditCustomRole ? (
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Base security level: <strong>{activeEditCustomRole.baseRole}</strong> ·{' '}
                    {activeEditCustomRole.allowedTabs.length} module
                    {activeEditCustomRole.allowedTabs.length === 1 ? '' : 's'} assigned automatically.
                  </p>
                ) : (
                  <>
                    <p className="text-xs text-slate-700">
                      <strong className="text-emerald-700">Can do:</strong> {editRoleDef.canSummary}
                    </p>
                    <p className="text-xs text-slate-700">
                      <strong className="text-rose-700">Cannot do:</strong> {editRoleDef.cannotSummary}
                    </p>
                  </>
                )}
              </div>

              {editError && (
                <p className="text-xs text-red-600 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {editError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-sm w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#EF4A23]" />
                <h4 className="text-sm font-bold">Reset User Password</h4>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Set a new password for <strong>{resetTarget.name}</strong> ({resetTarget.phone}). Active sessions for this user will be signed out immediately.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password (min 6 chars) *
                </label>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    autoFocus
                    required
                    minLength={6}
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showResetPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {resetError && (
                  <p className="text-xs text-red-600 font-medium mt-1.5">{resetError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {resetting ? 'Saving...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-sm w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-[#EF4A23]" />
                <h4 className="text-sm font-bold">Delete User</h4>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Are you sure you want to permanently remove <strong>{deleteTarget.name}</strong> ({deleteTarget.phone})? Their login link will stop working immediately.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDeleteConfirmed()}
                  className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Delete User'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Create / Edit Custom Role Modal */}
      {roleModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setRoleModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#081621] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#EF4A23]" />
                <div>
                  <h4 className="text-sm font-bold leading-tight">
                    {editingCustomRole ? `Edit Role: ${editingCustomRole.name}` : 'Create Custom Role'}
                  </h4>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Define a custom role name, badge color, base security level, and allowed modules.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomRole} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Role Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    autoFocus
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="e.g. Senior Accountant, Social Admin"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Base Security Level *
                  </label>
                  <select
                    value={newRoleBase}
                    onChange={(e) => {
                      const nextBase = e.target.value as Exclude<StaffUserRole, 'Owner'>;
                      setNewRoleBase(nextBase);
                      const maxAllowed = new Set(STAFF_ROLE_DEFINITIONS[nextBase].allowedMaxTabs);
                      setNewRoleTabs((prev) => {
                        const kept = prev.filter(
                          (t) => maxAllowed.has(t) && t !== 'staff-accounts' && t !== 'settings'
                        );
                        return kept.length > 0
                          ? kept
                          : [...STAFF_ROLE_DEFINITIONS[nextBase].defaultTabs].filter(
                              (t) => t !== 'staff-accounts' && t !== 'settings'
                            );
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB] cursor-pointer"
                  >
                    {BASE_ROLES_FOR_CUSTOM.map((b) => (
                      <option key={b} value={b}>
                        {b} — {STAFF_ROLE_DEFINITIONS[b].tagline}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Short Description (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={newRoleDesc}
                    onChange={(e) => setNewRoleDesc(e.target.value)}
                    placeholder="What this role handles in the shop"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Badge Color
                  </label>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {(Object.keys(CUSTOM_ROLE_BADGE_TONES) as CustomRoleBadgeTone[]).map((toneKey) => {
                      const tone = CUSTOM_ROLE_BADGE_TONES[toneKey];
                      const active = newRoleTone === toneKey;
                      return (
                        <button
                          key={toneKey}
                          type="button"
                          onClick={() => setNewRoleTone(toneKey)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                            active
                              ? `${tone.badgeClass} ring-2 ring-offset-1 ring-slate-300`
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full ${tone.swatchClass}`} />
                          {tone.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Allowed Modules Picker */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Allowed Admin Modules ({newRoleTabs.length} selected)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Users &amp; Roles and Settings remain Owner-only for safety. Available modules follow the <strong>{newRoleBase}</strong> security cap.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setNewRoleTabs(
                          STAFF_ROLE_DEFINITIONS[newRoleBase].defaultTabs.filter(
                            (t) => t !== 'staff-accounts' && t !== 'settings'
                          )
                        )
                      }
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      Base Default
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNewRoleTabs(
                          STAFF_ROLE_DEFINITIONS[newRoleBase].allowedMaxTabs.filter(
                            (t) => t !== 'staff-accounts' && t !== 'settings'
                          )
                        )
                      }
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      Max Allowed
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pr-1">
                  {MANAGEABLE_PERMISSION_OPTIONS.filter(
                    (opt) => opt.id !== 'staff-accounts' && opt.id !== 'settings'
                  ).map((opt) => {
                    const allowedByBase =
                      STAFF_ROLE_DEFINITIONS[newRoleBase].allowedMaxTabs.includes(opt.id);
                    const checked = allowedByBase && newRoleTabs.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                          !allowedByBase
                            ? 'bg-slate-100/80 border-slate-200 text-slate-400 cursor-not-allowed'
                            : checked
                              ? 'bg-white border-[#3749BB]/50 text-slate-900 shadow-[0_1px_2px_rgba(55,73,187,0.08)] cursor-pointer'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!allowedByBase}
                          checked={checked}
                          onChange={() => {
                            if (!allowedByBase) return;
                            setNewRoleTabs((prev) =>
                              prev.includes(opt.id)
                                ? prev.filter((t) => t !== opt.id)
                                : [...prev, opt.id]
                            );
                          }}
                          className="mt-0.5 rounded border-slate-300 text-[#3749BB] focus:ring-[#3749BB] disabled:opacity-40"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 font-semibold leading-snug">
                            <span className="truncate">{opt.label}</span>
                            {!allowedByBase && <Lock className="w-3 h-3 shrink-0 text-slate-400" />}
                          </span>
                          <span className="block text-[10px] text-slate-500 leading-snug mt-0.5">
                            {opt.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {customRoleError && (
                <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {customRoleError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span>Preview:</span>
                  <span
                    className={`px-2 py-0.5 rounded-md border font-bold ${
                      CUSTOM_ROLE_BADGE_TONES[newRoleTone].badgeClass
                    }`}
                  >
                    {newRoleName.trim() || 'Role Name'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRoleModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCustomRole}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingCustomRole
                      ? 'Saving...'
                      : editingCustomRole
                        ? 'Save Role Changes'
                        : 'Create Role'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
