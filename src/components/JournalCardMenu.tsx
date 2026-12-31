import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { App } from 'obsidian';
import { JournalEntry } from '../utils/utils';
import { strings } from '../i18n';
import { DeleteConfirmModal } from '../utils/DeleteConfirmModal';
import { useClickOutside } from '../hooks/useClickOutside';
import { Icon } from './ui/Icon';

interface MenuContextValue {
	openMenuId: string | null;
	setOpenMenuId: (id: string | null) => void;
}

const MenuContext = createContext<MenuContextValue | null>(null);

/** Only one card menu can be open at a time. */
export const MenuProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
	const [openMenuId, setOpenMenuId] = useState<string | null>(null);
	return (
		<MenuContext.Provider value={{ openMenuId, setOpenMenuId }}>
			{children}
		</MenuContext.Provider>
	);
};

const useMenuContext = () => {
	const context = useContext(MenuContext);
	if (!context) throw new Error('useMenuContext must be used within MenuProvider');
	return context;
};

interface JournalCardMenuProps {
	app: App;
	entry: JournalEntry;
	onDelete: () => void;
}

export const JournalCardMenu: React.FC<JournalCardMenuProps> = ({ app, entry, onDelete }) => {
	const { openMenuId, setOpenMenuId } = useMenuContext();
	const menuId = entry.file.path;
	const isOpen = openMenuId === menuId;
	const rootRef = useRef<HTMLDivElement>(null);
	const close = useCallback(() => setOpenMenuId(null), [setOpenMenuId]);
	useClickOutside(rootRef, isOpen, close);

	return (
		<div className="journal-card-menu-wrap" ref={rootRef} onClick={(event) => event.stopPropagation()}>
			<button
				type="button"
				className="journal-card-menu-button"
				aria-label={strings.common.more}
				aria-haspopup="menu"
				aria-expanded={isOpen}
				title={strings.common.more}
				onClick={() => setOpenMenuId(isOpen ? null : menuId)}
			>
				<Icon name="menu" size={18} />
			</button>
			{isOpen && (
				<div className="journal-card-menu" role="menu">
					<button
						type="button"
						role="menuitem"
						className="journal-card-menu-item"
						onClick={() => {
							setOpenMenuId(null);
							new DeleteConfirmModal(app, {
								message: strings.card.deleteConfirm(entry.title || entry.file.basename),
								confirmText: strings.common.delete,
								cancelText: strings.common.cancel,
								onConfirm: onDelete,
							}).open();
						}}
					>
						<Icon name="trash" size={15} />
						<span>{strings.common.delete}</span>
					</button>
				</div>
			)}
		</div>
	);
};
