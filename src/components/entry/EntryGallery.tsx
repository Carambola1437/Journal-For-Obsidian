import React from 'react';
import { App } from 'obsidian';
import { strings } from '../../i18n';
import { Icon } from '../ui/Icon';
import { imageLinkTarget } from '../../utils/noteFormat';
import { pickImages, resolveImageUrl } from '../../utils/imageLinks';

interface EntryGalleryProps {
	app: App;
	sourcePath: string;
	images: string[];
	onChange: (next: string[]) => void;
}

/** Photo section for the entry editor: photos are grouped here, above the prose. */
export const EntryGallery: React.FC<EntryGalleryProps> = ({ app, sourcePath, images, onChange }) => {
	const move = (index: number, direction: -1 | 1) => {
		const target = index + direction;
		if (target < 0 || target >= images.length) return;
		const next = [...images];
		[next[index], next[target]] = [next[target], next[index]];
		onChange(next);
	};

	return (
		<section className="aj-photo-section">
			<div className="aj-section-heading">
				<h2>
					{strings.entryEditor.photos}
					{images.length > 0 && <span className="aj-count">{images.length}</span>}
				</h2>
				<button
					type="button"
					className="aj-add-photo-button"
					onClick={() => pickImages(app, (links) => onChange([...images, ...links]))}
				>
					<Icon name="plus" size={15} strokeWidth={2.2} />
					{strings.entryEditor.addPhotos}
				</button>
			</div>

			{images.length === 0 ? (
				<button
					type="button"
					className="aj-photo-empty"
					onClick={() => pickImages(app, (links) => onChange([...images, ...links]))}
				>
					<span className="aj-photo-empty-icon"><Icon name="image" size={26} /></span>
					<span>{strings.entryEditor.noImages}</span>
					<small>{strings.entryEditor.addPhotos}</small>
				</button>
			) : (
				<div className="aj-photo-grid">
					{images.map((link, index) => {
						const url = resolveImageUrl(app, link, sourcePath);
						return (
							<figure className="aj-photo-item" key={`${link}-${index}`}>
								{url
									? <img src={url} alt={imageLinkTarget(link)} loading="lazy" draggable={false} />
									: <div className="aj-photo-broken"><Icon name="image" size={22} /></div>}
								<figcaption className="aj-photo-controls">
									<button
										type="button"
										title={strings.entryEditor.moveLeft}
										aria-label={strings.entryEditor.moveLeft}
										onClick={() => move(index, -1)}
										disabled={index === 0}
									>
										<Icon name="chevron-left" size={14} />
									</button>
									<button
										type="button"
										className="is-danger"
										title={strings.entryEditor.removePhoto}
										aria-label={strings.entryEditor.removePhoto}
										onClick={() => onChange(images.filter((_, i) => i !== index))}
									>
										<Icon name="trash" size={13} />
									</button>
									<button
										type="button"
										title={strings.entryEditor.moveRight}
										aria-label={strings.entryEditor.moveRight}
										onClick={() => move(index, 1)}
										disabled={index === images.length - 1}
									>
										<Icon name="chevron-right" size={14} />
									</button>
								</figcaption>
							</figure>
						);
					})}
				</div>
			)}
		</section>
	);
};
